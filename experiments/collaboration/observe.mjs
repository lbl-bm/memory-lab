// Local adapter for lib0 ObservableV2. The callback stays unwrapped. The timeline
// contains primitive values and WeakRefs only. No owner is inferred from names.
export function observe(emitter) {
  const on = emitter.on, off = emitter.off, rows = [], scopes = [];
  function stack() {
    return new Error().stack.split('\n').slice(3, 6).map(line => line.trim()
      .replace(/(?:file:\/\/)?\/[^()]*\/node_modules\//, '')
      .replace(/(?:file:\/\/)?\/[^()]*\/experiments\//, 'experiments/'));
  }
  let current = null, sequence = 0;
  function scope(kind, id, release, fn) {
    if (current) throw Error('Overlapping scopes');
    const owner = { kind, id, release, start: ++sequence, end: null };
    scopes.push(owner);
    current = owner;
    try { return fn(); } finally { current = null; }
  }
  emitter.on = function (event, callback) {
    const duplicate = this._observers.get(event)?.has(callback);
    const result = on.call(this, event, callback);
    if (duplicate) {
      const existing = rows.find(r => !r.removed && r.event === event && r.ref.deref() === callback);
      if (existing) existing.ambiguous = true;
    } else {
      const frames = stack();
      rows.push({ id: rows.length + 1, scope: current?.id ?? null, added: ++sequence,
        event, frames, ref: new WeakRef(callback), removed: null, ambiguous: false });
    }
    return result;
  };
  emitter.off = function (event, callback) {
    const result = off.call(this, event, callback);
    for (const row of rows) if (!row.removed && row.event === event && row.ref.deref() === callback) {
      row.removed = ++sequence;
      row.releaseFrames = stack();
    }
    return result;
  };
  return {
    scope,
    end(id) {
      const owner = scopes.find(s => s.id === id);
      if (!owner || owner.end !== null) throw Error('No open scope');
      owner.end = ++sequence;
    },
    async sample(heapId) {
      const registrations = [];
      for (const { ref, ...row } of rows) {
        const fn = ref.deref(), set = emitter._observers.get(row.event);
        const active = !row.removed && !!fn && !!set?.has(fn);
        registrations.push({ ...row, active, callback: active ? await heapId(fn) : null, set: active ? await heapId(set) : null });
      }
      return { holder: await heapId(emitter), sequence, scopes: structuredClone(scopes), registrations };
    },
    // Only used by the isolated replay after both analyses and a sham wait.
    detach(ids) {
      for (const id of ids) {
        const row = rows.find(r => r.id === id);
        const owner = scopes.find(s => s.id === row?.scope);
        const fn = row?.ref.deref();
        if (!owner?.end || owner.release !== 'at-end' || !fn || row.ambiguous || row.removed ||
            !emitter._observers.get(row.event)?.has(fn)) throw Error('Requested edge is not eligible');
        emitter.off(row.event, fn);
      }
    }
  };
}
