import idl from 'jsdom/lib/jsdom/living/generated/utils.js';

// Read the jsdom implementation table as a cross-check, never retain the entry.
// No callback is wrapped, renamed or fired by the probe.
export function install(win, map) {
  const proto = win.EventTarget.prototype;
  const on = proto.addEventListener, off = proto.removeEventListener;
  const rows = [], scopes = [];
  let active, seq = 0;
  const lookup = (host, name, fn, capture) => idl.implForWrapper(host)._eventListeners[name]?.find(r =>
    r.callback.objectReference === fn && r.options.capture === capture);
  function matches(host, type, fn, capture) {
    return rows.find(r => !r.removed && r.host === host && r.type === type && r.ref.deref() === fn && r.capture === capture);
  }
  function frame() {
    const pos = new Error().stack.split('\n').map(line => /transfer\.js:(\d+):(\d+)/.exec(line)).find(Boolean);
    if (!pos) return null;
    const e = map.findEntry(Number(pos[1]) - 1, Number(pos[2]) - 1);
    return e.originalSource ? { file: e.originalSource.split('node_modules/').at(-1),
      line: e.originalLine + 1, column: e.originalColumn + 1 } : null;
  }
  proto.addEventListener = function (type, fn, opts) {
    const result = on.apply(this, arguments);
    if ((this !== win && this !== win.document) || typeof fn !== 'function' || typeof type !== 'string') return result;
    const capture = typeof opts === 'boolean' ? opts : !!opts?.capture;
    const collision = matches(this, type, fn, capture);
    if (collision) collision.ambiguous = true;
    else if (active && lookup(this, type, fn, capture)) {
      rows.push({ id: rows.length + 1, scope: active.key, at: ++seq, site: frame(), host: this, type, capture,
        ambiguous: opts != null && typeof opts !== 'boolean', ref: new WeakRef(fn), removed: null });
    }
    return result;
  };
  proto.removeEventListener = function (type, fn, opts) {
    const result = off.apply(this, arguments);
    if (this === win || this === win.document) {
      const capture = typeof opts === 'boolean' ? opts : !!opts?.capture;
      const row = matches(this, type, fn, capture);
      if (row && !lookup(this, type, fn, capture)) { row.removed = ++seq; row.releasedAt = frame(); }
    }
    return result;
  };
  return {
    scope(key, shared, fn) {
      active = { key, shared, start: ++seq, end: null };
      scopes.push(active);
      try { return fn(); } finally { active = null; }
    },
    close(key) { scopes.find(s => s.key === key).end = ++seq; },
    async sample(heapId) {
      const entries = [];
      for (const { ref, host, ...row } of rows) {
        const fn = ref.deref();
        const entry = fn && lookup(host, row.type, fn, row.capture);
        entries.push({ ...row, target: host === win ? 'window' : 'document',
          impl: await heapId(idl.implForWrapper(host)), entry: await heapId(entry),
          wrapper: await heapId(entry?.callback), callback: await heapId(fn), active: !!entry });
      }
      return { seq, entries, scopes: structuredClone(scopes) };
    },
    detach(id) {
      const r = rows.find(item => item.id === id), s = scopes.find(item => item.key === r?.scope);
      if (!s?.end || s.shared || r.ambiguous || r.removed || !r.ref.deref()) throw Error('ineligible');
      r.host.removeEventListener(r.type, r.ref.deref(), r.capture);
      if (!r.removed) throw Error('unconfirmed removal');
    }
  };
}
