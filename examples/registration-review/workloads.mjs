// Only weak diagnostic references survive close. Application release handles are
// created by the workload and remain part of its normal lifetime.
export function installReviewWorkload(mode) {
  class Subscription { handle() { this.count = (this.count ?? 0) + 1; } }
  const owner = document, type = 'review-cycle', alternate = window;
  const two = mode === 'independent' || mode === 'manual-independent';
  const jq = mode.startsWith('jquery-'), manual = mode === 'manual-independent' || mode === 'move-all';
  const lanes = Array.from({length: two ? 2 : 1}, () => ({ controller: manual || jq ? null : new AbortController(), weak: [] }));
  const first = [];
  globalThis.qualityWorkspace = {};
  globalThis.qualityEventRoot = owner;
  let mounted, cycle = 0;
  function register(lane, label) {
    const handler = label.handle.bind(label);
    if (jq) jQuery(owner).on(type + '.reviewLocal', handler);
    else owner.addEventListener(type, handler, lane.controller ? { signal: lane.controller.signal } : false);
    lane.weak.push(new WeakRef(handler));
    return handler;
  }
  globalThis.qualityMount = () => {
    cycle++;
    mounted = lanes.map(lane => {
      if (mode === 'bounded-panel' && lane.weak.length >= 8) {
        const previous = lane.weak.shift().deref();
        if (previous) owner.removeEventListener(type, previous);
      }
      const label = new Subscription(), handler = register(lane, label);
      if (cycle === 1) first.push(new WeakRef(label));
      return { label, handler };
    });
  };
  globalThis.qualityMounted = index => mounted[index].label;
  globalThis.qualityClose = () => {
    if (mode === 'jquery-off') for (const x of mounted) jQuery(owner).off(type + '.reviewLocal', x.handler);
    mounted = null;
  };
  globalThis.qualityFollowup = () => {
    if (mode === 'independent') {
      // Lose one unlabelled later registration from one of two independent lanes.
      owner.removeEventListener(type, lanes[0].weak.at(-1).deref());
    }
    if (mode === 'move-all') for (const ref of lanes[0].weak) {
      const h = ref.deref();
      owner.removeEventListener(type, h);
      alternate.addEventListener(type,h);
    }
  };
  globalThis.reviewControllerCount = lanes.filter(x => x.controller).length;
  globalThis.reviewController = i => lanes[i].controller;
  globalThis.reviewDispatch = () => {
    const subjects = first.map(ref => ref.deref());
    const old = subjects.map(x => x?.count ?? 0);
    owner.dispatchEvent(new Event(type));
    return subjects.map((x,i) => (x?.count ?? 0) - old[i]);
  };
  globalThis.reviewManualRelease = i => {
    for (const ref of lanes[i].weak) {
      const h = ref.deref();
      if (h) owner.removeEventListener(type,h);
    }
  };
}
// This observer is only for independent source diagnostics. The grouping command
// never reads it. WeakMap keys do not give the collector ownership of a callback.
export function installOriginProbe() {
  const origins = new WeakMap(), add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(type, handler, options) {
    const result = Reflect.apply(add, this, arguments);
    if (this === document && typeof handler === 'function') {
      const frames = new Error().stack.split('\n').slice(2).filter(line => /memory-lab-workload\.js|jquery-3\.7\.1\.js/.test(line));
      if (!origins.has(handler)) origins.set(handler,frames);
    }
    return result;
  };
  globalThis.reviewOrigin = handler => origins.get(handler) ?? null;
}
