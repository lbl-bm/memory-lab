// Bounded, same-realm write history. A watch transfers matching rows to the
// protected pool. It never copies the contents of the global stream.
const limits = Object.freeze({ map: 112, set: 32, subscription: 80, paired: 80, protected: 64, watches: 64 });
export const nativeBudget = Object.freeze({
  maxResources: 144, maxEvents: 1024, maxObjects: 2048,
  // Cumulative ceilings. Unused early slots are available to later phases.
  eventQuota: phase => ({ setup: 32, warmup: 224, 'return-1': 448, 'return-2': 672,
    'return-3': 896, followup: 960 })[phase] ?? 1024,
});
const object = x => x !== null && (typeof x === 'object' || typeof x === 'function');
const weak = x => object(x) ? new WeakRef(x) : null;
const field = (obj, key) => Object.getOwnPropertyDescriptor(obj, key)?.value;
const fields = obj => Object.getOwnPropertyNames(obj).slice(0, 96).filter(k => /^[\w$]{1,80}$/.test(k));
function type(obj) {
  const ctor = field(Object.getPrototypeOf(obj) ?? {}, 'constructor');
  const name = typeof ctor === 'function' && field(ctor, 'name');
  return typeof name === 'string' ? name.slice(0, 100) : null;
}
const inMap = (map, key, value) => map instanceof Map && Map.prototype.get.call(map, key) === value;
const inSet = (set, value) => set instanceof Set && Set.prototype.has.call(set, value);

function findCallback(receiver, callback) {
  const queue = [[receiver, []]], seen = new Set([receiver]);
  for (let i = 0; i < queue.length && i < 512; i++) {
    const [obj, path] = queue[i];
    for (const name of fields(obj)) {
      const value = field(obj, name);
      if (value === callback) return [...path, name];
      if (value && typeof value === 'object' && path.length < 3 && !seen.has(value) && queue.length < 512) {
        seen.add(value);
        queue.push([value, [...path, name]]);
      }
    }
  }
  return null;
}

// Recheck the original slot and the exact identity at each boundary. A
// collected container and an unlinked member are different observations.
function inspect(entry, target, prove) {
  const owner = entry.owner.deref(), value = entry.value.deref();
  if (!owner) return 'owner-collected';
  if (entry.kind === 'subscription') {
    const store = entry.storage;
    let current = owner, container = owner;
    if (store) {
      if (store.parent?.deref() !== owner) return 'unknown';
      const reader = store.reader?.deref();
      if (store.reader && !reader) return 'unknown';
      container = reader ? Reflect.apply(reader, owner, []) : field(owner, store.field);
      if (!container || container !== store.owner.deref()) return 'changed';
      if (!value) return 'member-collected';
      if (store.value.deref() !== value) return 'unknown';
      if (inspect(store, value) !== 'present') return 'changed';
      current = store.value.deref();
    } else {
      for (const key of entry.path) current = object(current) && field(current, key);
    }
    if (!target || !value) return 'member-collected';
    if (current !== value || entry.parent.deref() !== target) return 'changed';
    if (prove && entry.read) {
      const captured = entry.read(current, entry.site);
      if (captured !== target) return 'unknown';
      prove(container, current, captured);
    }
    return 'present';
  }
  if (!target || !value) return 'member-collected';
  if ((entry.path.length ? field(value, entry.path[0]) : value) !== target) return 'changed';
  if (entry.kind === 'set') return inSet(owner, value) ? 'present' : 'changed';
  const key = entry.weakKey ? entry.weakKey.deref() : entry.key;
  if (entry.weakKey && !key) return 'key-collected';
  return inMap(owner, key, value) ? 'present' : 'changed';
}

function match(entry, target) {
  const owner = entry.owner.deref(), value = entry.value.deref();
  if (!owner || !value) return;
  if (entry.kind === 'subscription') {
    if (entry.parent.deref() !== target) return;
    return findCallback(owner, value);
  }
  if (value === target) return [];
  const name = fields(value).find(k => field(value, k) === target);
  if (name) return [name];
}

export function ownershipObserver(meter) {
  const recent = { map: [], set: [], subscription: [], paired: [] }, watches = [];
  const subscribers = new WeakMap();
  const roles = new WeakMap(), ids = new WeakMap();
  let seq = 0, next = 0, pinned = 0, errors = 0, ends = 0, relations = 0;
  const count = (stage, op, kept, phase) => meter.record(stage, op, kept ? 'kept' : 'dropped', phase);
  function identify(obj) {
    if (!object(obj)) return null;
    if (!ids.has(obj)) ids.set(obj, 'w' + ++next);
    return ids.get(obj);
  }
  function role(obj, item, key) {
    if (!object(obj)) return;
    if (!roles.has(obj)) roles.set(obj, []);
    roles.get(obj).push({ item, key });
  }
  function push(pool, entry) {
    const queue = recent[pool];
    if (queue.length === limits[pool]) {
      let index = 0;
      if (pool === 'paired') {
        // Prefer the most recent member per site before repeated writes from
        // a single loop. All competing sites share the same bounded pool.
        const seen = new Set([entry.site]);
        for (let i = queue.length - 1; i >= 0; i--) {
          if (seen.has(queue[i].site)) index = i;
          seen.add(queue[i].site);
        }
      }
      const [evicted] = queue.splice(index, 1);
      meter.record('writes', evicted.kind, 'rejected', evicted.phase);
      if (pool === 'paired') meter.record('paired', evicted.kind, 'rejected', evicted.phase);
      const parent = evicted.parent?.deref();
      if (parent && subscribers.get(parent) === evicted) subscribers.delete(parent);
    }
    queue.push(entry);
    if (pool === 'paired') count('paired', entry.kind, true, entry.phase);
  }
  // A container write following a callback that captures the same object
  // is a possible ownership chain. Reserve both events without duplicating them.
  function pair(obj) {
    const previous = subscribers.get(obj);
    if (!previous) return false;
    const index = recent.subscription.indexOf(previous);
    if (index >= 0) {
      recent.subscription.splice(index, 1);
      push('paired', previous);
    }
    return true;
  }
  function write(receiver, op, site, self, args, index, result, info) {
    const kind = op === 'set' ? 'map' : op === 'add' ? 'set' : 'subscription';
    try {
      let owner = receiver;
      const value = args[kind === 'map' ? 1 : index], key = args[0];
      if (!object(value) || !object(receiver)) return count('writeCalls', kind, false);
      if (kind === 'map' && !inMap(owner, key, value)) {
        // A collection facade may expose a single own Map containing this pair.
        if (!object(self) || receiver instanceof WeakMap) return count('writeCalls', kind, false);
        const maps = fields(receiver).map(k => field(receiver, k)).filter(v => inMap(v, key, value));
        if (maps.length !== 1) return count('writeCalls', kind, false);
        owner = maps[0];
      }
      if (kind === 'set' && !inSet(owner, value)) return count('writeCalls', kind, false);
      if (kind === 'subscription' && (!object(self) || typeof value !== 'function')) return count('writeCalls', kind, false);
      const entry = { seq: ++seq, phase: meter.current, kind, site, owner: weak(owner), value: weak(value), parent: weak(self) };
      if (info?.reader) {
        entry.reader = weak(info.reader);
        entry.field = info.field;
      }
      let paired = false;
      if (kind === 'map') {
        if (object(key)) entry.weakKey = weak(key);
        else entry.key = key;
        if (entry.parent) {
          paired = pair(value);
          for (const k of fields(value)) if (pair(field(value, k))) paired = true;
        }
      }
      if (kind === 'subscription') {
        entry.read = info?.read;
        entry.stored = info?.stored;
        entry.token = weak(result);
        subscribers.set(self, entry);
      }
      push(paired ? 'paired' : kind, entry);
      count('writeCalls', kind, true);
      count('writes', kind, true);
      return entry.seq;
    } catch {
      errors++;
      count('writeCalls', kind, false);
    }
  }
  function findStorage(registration) {
    const holder = registration.owner.deref(), callback = registration.value.deref();
    if (!holder || !callback) return;
    for (const queue of Object.values(recent)) {
      const storage = queue.find(s => s.seq === registration.stored);
      if (!storage || storage.phase !== registration.phase || storage.parent?.deref() !== holder ||
          storage.value.deref() !== callback || !['set','map'].includes(storage.kind)) continue;
      const container = storage.owner.deref();
      if (!container) return;
      const name = storage.field ?? fields(holder).find(k => field(holder, k) === container);
      if (!name) return;
      return { queue, storage, name };
    }
  }
  function sample(link, target, when) {
    return inspect(link, target, (container, member, receiver) => {
      const proof = link.proof[when] = { container: identify(container), member: identify(member),
        receiver: identify(receiver), site: link.site, path: [...link.path] };
      // At most one direct data edge to a separately declared peer from the
      // same generation. Recheck that exact field. Never follow an accessor.
      const first = link.proof.watch?.related;
      const names = when === 'watch' ? fields(receiver) : first ? [first.field] : [];
      for (const name of names) {
        const obj = field(receiver, name);
        if (!object(obj) || obj === receiver) continue;
        const other = watches.find(w => w.phase === link.phase && w.ref.deref() === obj);
        if (!other) continue;
        proof.related = { field: name, identity: other.identity, objectId: other.objectId };
        relations++;
        count('relations', when, true);
        break;
      }
    });
  }
  function watch(target, objectId, label) {
    if (!object(target) || watches.length === limits.watches || watches.some(w => w.label === label)) {
      count('links', 'watch', false);
      return false;
    }
    const row = { objectId, label, identity: identify(target), type: type(target), ref: weak(target), enrolledAt: seq,
      phase: meter.current, links: [], ends: {} };
    watches.push(row);
    count('links', 'watch', true);
    role(target, row, 'target');
    for (const queue of Object.values(recent)) {
      for (let i = queue.length - 1; i >= 0; i--) {
        const entry = queue[i];
        try {
          const nested = entry.stored && entry.parent?.deref() === target ? findStorage(entry) : undefined;
          const path = entry.stored ? nested && [nested.name, nested.storage.kind] : match(entry, target);
          if (!path) {
            if (entry.kind === 'subscription' && entry.parent.deref() === target) count('unverified', 'subscription', false);
            continue;
          }
          const cost = nested ? 2 : 1;
          if (pinned + cost > limits.protected || row.links.length >= 8) {
            count('links', entry.kind, false);
            continue;
          }
          const link = { ...entry, path, ends: {}, ids: {}, types: {}, target: row.ref };
          if (entry.kind === 'subscription') link.proof = { stored: entry.stored ?? null };
          if (nested) {
            const s = nested.storage;
            link.storage = { ...s, field: nested.name, path: [],
              ids: { owner: identify(s.owner.deref()), value: identify(s.value.deref()), parent: identify(s.parent.deref()) } };
          }
          if (sample(link, target, 'watch') !== 'present') {
            count('unverified', entry.kind, false);
            continue;
          }
          for (const name of ['parent', 'owner', 'value', 'token']) {
            const obj = entry[name]?.deref();
            if (!obj) continue;
            link.ids[name] = identify(obj);
            link.types[name] = type(obj);
            if (name !== 'parent' || entry.kind !== 'subscription') role(obj, link, name);
          }
          row.links.push(link);
          queue.splice(i, 1);
          if (nested) {
            nested.queue.splice(nested.queue.indexOf(nested.storage), 1);
            count('links', nested.storage.kind, true);
          }
          if (subscribers.get(target) === entry) subscribers.delete(target);
          pinned += cost;
          count('links', entry.kind, true);
        } catch { errors++; }
      }
    }
    return true;
  }
  function closing(obj, site) {
    const matches = roles.get(obj);
    let stored = false;
    for (const { item, key } of matches ?? []) {
      if (item.ends[key]) continue;
      try {
        item.ends[key] = { site, phase: meter.current, ...(item.target && { slot: inspect(item, item.target.deref()) }) };
        ends++;
        count('ends', key, true);
        stored = true;
      } catch { errors++; }
    }
    count('writeCalls', 'lifecycle', stored);
  }
  function snapshot() {
    const rows = watches.map(({ ref, links, ...target }) => {
      const value = ref.deref();
      count('checks', 'target', true);
      return { ...target, alive: !!value, links: links.map(entry => {
        const { seq, kind, phase, site, ids, types, path, ends } = entry;
        let after = 'unknown';
        try { after = sample(entry, value, 'final'); } catch { errors++; }
        count('checks', kind, true);
        const result = { seq, kind, phase, site, ids, types, path, ends, atWatch: 'present', after };
        if (entry.proof) result.proof = entry.proof;
        if (entry.storage) {
          const { seq, phase, kind, field, ids, site } = entry.storage;
          result.storage = { seq, phase, kind, field, ids, site };
          count('checks', kind, true);
        }
        return result;
      }) };
    });
    const pending = Object.values(recent).reduce((sum, list) => sum + list.length, 0);
    const resources = pending + pinned;
    // Bound five weak identities per write even when slots share objects.
    return structuredClone({ rows, errors, limits, at: meter.current,
      slots: { resources, events: resources + ends + relations + 2 * (watches.length + pinned),
        identitiesUpperBound: resources * 5 + watches.length },
      protected: pinned, pending, ends, relations });
  }
  return { write, watch, closing, snapshot };
}
