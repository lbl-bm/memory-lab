// Observation handles live only within a single CDP group, outside the measured heap.
async function idOf(cdp, objectId) {
  if (!objectId) throw Error('Missing CDP object handle');
  const { heapSnapshotObjectId } = await cdp.send('HeapProfiler.getHeapObjectId', { objectId });
  const id = Number(heapSnapshotObjectId);
  if (!Number.isSafeInteger(id) || id <= 0) throw Error('Object identity unavailable');
  return id;
}
export async function registrations(cdp, expressions) {
  const group = 'listener-inventory';
  const roots = [];
  try {
    for (const expression of expressions) {
      const { result } = await cdp.send('Runtime.evaluate', { expression, objectGroup: group });
      const rootId = await idOf(cdp, result.objectId);
      const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId, depth: 0 });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 1, pierce: false });
      const entries = [];
      for (const item of listeners) {
        if (!Number.isSafeInteger(item.backendNodeId)) throw Error('Listener owner unavailable');
        if (item.backendNodeId !== node.backendNodeId) continue;
        entries.push({ type: item.type, capture: item.useCapture, handlerId: await idOf(cdp, item.originalHandler?.objectId) });
      }
      entries.sort((a, b) => a.handlerId - b.handlerId || a.type.localeCompare(b.type) || Number(a.capture) - Number(b.capture));
      roots.push({ rootId, backendNodeId: node.backendNodeId, entries });
    }
    return roots;
  } finally { await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group }); }
}
