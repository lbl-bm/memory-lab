// Synthetic browser controls. The callback factories capture no workload state.
export function installBrowserControl(mode) {
  class Record {
    handle() { this.calls = (this.calls ?? 0) + 1; }
    lexical() { return () => this.handle(); }
  }
  const signalMode = mode.startsWith('signal-');
  const target = signalMode ? document.body.appendChild(document.createElement('button')) : document;
  globalThis.qualityWorkspace = {};
  globalThis.qualityEventRoot = target;
  const event = signalMode ? 'pointerup' : 'memory-lab-cycle';
  let current, first, firstHandler, cycle = 0;
  globalThis.qualityMount = () => {
    cycle++;
    const label = new Record();
    const handler = mode.startsWith('lexical') ? label.lexical() : label.handle.bind(label);
    const controller = signalMode ? new AbortController() : null;
    if (mode !== 'singleton' || cycle === 1) {
      target.addEventListener(event, handler, controller ? { signal: controller.signal } : false);
      target.dispatchEvent(new Event(event));
      if (label.calls !== 1) throw Error('Dispatch did not reach this receiver exactly once');
    }
    if (cycle === 1) { first = new WeakRef(label); firstHandler = new WeakRef(handler); }
    current = { label, handler, controller };
  };
  globalThis.qualityMounted = () => current.label;
  globalThis.qualityClose = () => {
    if (mode.endsWith('-release') || mode === 'signal-abort') {
      if (mode === 'signal-abort') current.controller.abort();
      else target.removeEventListener(event, current.handler);
      const calls = current.label.calls;
      target.dispatchEvent(new Event(event));
      if (current.label.calls !== calls) throw Error('Released callback was invoked');
    }
    current = null;
  };
  globalThis.qualityFollowup = () => {
    if (mode !== 'transfer') return;
    const same = firstHandler.deref(), label = first.deref();
    if (!same || !label) throw Error('Original registration vanished before transfer');
    target.removeEventListener(event, same);
    // Move the exact same callback to another EventTarget, leaving the object live.
    window.addEventListener(event, same);
    const calls = label.calls;
    window.dispatchEvent(new Event(event));
    if (label.calls !== calls + 1) throw Error('New holder failed to dispatch');
  };
}
