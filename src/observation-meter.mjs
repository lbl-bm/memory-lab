// Aggregate fixed stages and internal operation names only. No callback, key or stack is retained.
export function observationMeter() {
  const counts = Object.create(null);
  let phase = 'setup';
  function record(layer, operation, outcome) {
    const table = counts[phase] ??= Object.create(null);
    const bucket = (table[layer] ??= Object.create(null))[operation] ??= { received: 0, kept: 0, dropped: 0 };
    if (outcome === 'rejected') {
      bucket.kept--;
      bucket.dropped++;
    } else {
      bucket.received++;
      bucket[outcome]++;
    }
  }
  return {
    phase(name) {
      if (!/^(setup|warmup|return-[1-5]|followup|reopen)$/.test(name)) throw Error('invalid-meter-phase');
      phase = name;
    },
    record,
    report() { return structuredClone(counts); },
  };
}
