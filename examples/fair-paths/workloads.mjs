// Runs in a fresh local Chromium context. The counter ledger holds only numbers.
export function installWorkload({form, mode, pad, fan}) {
  const root = new Array(pad).fill({});
  const named = form === 'nested-named-owner';
  const owner = named ? Object.create(null) : root;
  if (named) root.push(owner);
  const external = [], busy = [], responses = [], activeKeys = [];
  let mounted = [], next = 0, cycle = 0, pressure;
  class Visit {
    constructor() { this.key = next++; responses[this.key] = 0; }
    pulse() { responses[this.key]++; }
  }
  class Arrival {}
  const count = ['mixed','twins'].includes(mode) ? 2 : 1;
  function append(view) {
    if (named) {
      const key = 'item' + view.key;
      owner[key] = mode === 'weak' ? new WeakRef(view) : view;
      activeKeys.push(key);
    } else owner.push(mode === 'weak' ? new WeakRef(view) : view);
  }
  function removeOldest() {
    if (named) delete owner[activeKeys.shift()];
    else owner.splice(pad, 1);
  }
  function pulse() {
    const before = responses.slice(0, count);
    if (mode !== 'weak') {
      if (named) { for (const key of activeKeys) owner[key].pulse(); }
      else { for (let i = pad; i < owner.length; i++) owner[i].pulse(); }
    }
    for (const view of external) view.pulse();
    return before.map((value,i) => responses[i] - value);
  }
  globalThis.qualityWorkspace = root;
  globalThis.qualityPressure = () => busy[0];
  globalThis.qualityMounted = i => mounted[i];
  globalThis.qualityMount = () => {
    cycle++;
    for (let i=0; i < (cycle === 1 ? 1 : 3); i++) busy.push(new Arrival());
    if (cycle === 1) pressure = new Array(fan).fill(busy[0]);
    for (let i=0; i<count; i++) {
      const view = new Visit(); mounted.push(view);
      if (mode === 'outside' || mode === 'mixed' && i === 1) external.push(view);
      else {
        append(view);
        if (mode === 'weak') external.push(view);
      }
    }
  };
  globalThis.qualityClose = () => {
    const size = () => named ? activeKeys.length : owner.length - pad;
    const limit = mode === 'release' ? 0 : mode === 'warm' ? 10 : mode === 'evict' ? 2 : Infinity;
    while (size() > limit) removeOldest();
    mounted = [];
    if (pressure.length !== fan) throw Error('Lost ordinary reference array');
    return pulse();
  };
  globalThis.qualityFollowup = pulse;
}
