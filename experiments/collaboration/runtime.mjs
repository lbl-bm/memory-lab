import { Session } from 'node:inspector/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'Node', 'HTMLElement', 'Element', 'MutationObserver',
  'DOMParser', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'])
  Object.defineProperty(globalThis, name, { configurable: true, value: window[name] });

export { window };
export async function heapBridge(unobserved) {
  const inspector = new Session();
  if (!unobserved) {
    inspector.connect();
    await inspector.post('HeapProfiler.enable');
  }

  // Resolve identities only after snapshot bytes have been written. No inspector
  // handles or temporary globals survive to the next checkpoint.
  async function heapId(value) {
    if (!value) return null;
    globalThis.__observedValue = value;
    try {
      const { result } = await inspector.post('Runtime.evaluate', { expression: 'globalThis.__observedValue', objectGroup: 'ids' });
      const { heapSnapshotObjectId } = await inspector.post('HeapProfiler.getHeapObjectId', { objectId: result.objectId });
      return Number(heapSnapshotObjectId) || null;
    } finally { delete globalThis.__observedValue; }
  }
  return { inspector, heapId };
}

export async function settle() {
  for (let i = 0; i < 3; i++) { await wait(35); global.gc(); }
}
