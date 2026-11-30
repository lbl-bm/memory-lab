// Only this measured collector/engine pair has release and transfer controls.
const profile = { product: 'Chrome/158.0.8127.37', jsVersion: '15.8.62.31', revision: '@b8c2be851f62f6a394ec57955d7f31335d7cb6d4' };
const validId = n => Number.isSafeInteger(n) && n > 0;
const key = (...parts) => JSON.stringify(parts);

function validRoots(roots, declared) {
  if (!Array.isArray(roots) || !roots.length || roots.length > declared.length) return false;
  const ids = new Set(), backendIds = new Set();
  for (const root of roots) {
    if (!root || !declared.includes(root.rootId) || !validId(root.backendNodeId) || ids.has(root.rootId) || backendIds.has(root.backendNodeId)) return false;
    ids.add(root.rootId); backendIds.add(root.backendNodeId);
    if (!Array.isArray(root.entries) || root.entries.length > 2048) return false;
    const entries = new Set();
    for (const item of root.entries) {
      if (!item || !validId(item.handlerId) || typeof item.type !== 'string' || !item.type.length || typeof item.capture !== 'boolean') return false;
      const id = key(item.type, item.capture, item.handlerId);
      if (entries.has(id)) return false;
      entries.add(id);
    }
  }
  return true;
}

export function checkListenerInventory(inventory, identity, rootIds, points) {
  if (inventory?.version !== 1 || inventory.authority !== 'caller-collected-cdp') return 'unsupported-listener-inventory';
  if (Object.entries(profile).some(([field, value]) => inventory.profile?.[field] !== value)) return 'unverified-engine-profile';
  if (!identity.epochId || inventory.epochId !== identity.epochId) return 'listener-epoch-mismatch';
  if (!Array.isArray(inventory.checkpoints) || inventory.checkpoints.length !== points.length) return 'incomplete-listener-checkpoints';
  let owners;
  for (const [i, point] of points.entries()) {
    const p = inventory.checkpoints[i];
    if (!p || p.phase !== point.phase || p.cycle !== point.cycle || !/^[a-f0-9]{64}$/.test(p.snapshotSha256)) return 'listener-checkpoint-mismatch';
    if (!validRoots(p.before, rootIds) || !validRoots(p.after, rootIds) || JSON.stringify(p.before) !== JSON.stringify(p.after)) return 'incomplete-or-changing-listener-inventory';
    const stable = key(...p.before.map(r => [r.rootId, r.backendNodeId]));
    if (owners !== undefined && stable !== owners) return 'listener-owner-changed';
    owners = stable;
  }
  return null;
}

// Begin at all registered originals, independent of the literal path search. Native
// element indexes, weak/shortcut edges and opaque internal fields never contribute.
export function observeListenerReceivers(heap, roots, targetIds, meter, existingIndex = null) {
  const m = heap.snapshot.meta, nf = m.node_fields, ef = m.edge_fields;
  const nw = nf.length, ew = ef.length, ni = nf.indexOf('id'), nn = nf.indexOf('name');
  const nt = nf.indexOf('type'), ec = nf.indexOf('edge_count');
  const et = ef.indexOf('type'), en = ef.indexOf('name_or_index'), to = ef.indexOf('to_node');
  const nodeTypes = m.node_types[nt], edgeTypes = m.edge_types[et];
  const { nodes, edges, strings } = heap;
  const nodeType = n => nodeTypes[nodes[n + nt]];
  const nodeName = n => strings[nodes[n + nn]];
  const offsetById = new Map();
  const wanted = new Set(roots.flatMap(r => [r.rootId, ...r.entries.map(e => e.handlerId)]));
  const starts = existingIndex ? null : new Uint32Array(nodes.length / nw);
  if(existingIndex){
    for(const id of wanted){meter.add('indexProbes',1);try{offsetById.set(id,existingIndex.describeNode(id).nodeOffset);}catch(e){if(e.code!=='target-not-found')throw e;}}
  }
  for (let n = 0, e = 0; !existingIndex && n < nodes.length; n += nw) {
    starts[n / nw] = e;
    if (wanted.has(nodes[n + ni])) offsetById.set(nodes[n + ni], n);
    e += nodes[n + ec] * ew;
  }
  // Ambiguous or differently typed fields leave this suffix unsupported.
  function uniqueSlot(n, type, name) {
    const start = existingIndex ? existingIndex.outgoingStart(n/nw,meter)*ew : starts[n / nw], end = start + nodes[n + ec] * ew;
    let target = null;
    for (let e = start; e < end; e += ew) {
      if (meter) meter.add('slotEdges',1);
      if (edgeTypes[edges[e + et]] !== type || strings[edges[e + en]] !== name) continue;
      if (target !== null) return null;
      target = edges[e + to];
    }
    return target;
  }
  const witnesses = new Map(), cohorts = new Map();
  for (const root of roots) {
    const owner = offsetById.get(root.rootId);
    if (owner === undefined || nodeType(owner) !== 'native') return { reason: 'registered-dom-owner-missing-from-heap' };
    for (const entry of root.entries) {
      const fn = offsetById.get(entry.handlerId);
      if (fn === undefined) return { reason: 'registered-original-missing-from-heap' };
      if (nodeType(fn) !== 'closure') continue;
      const cohort = key(root.rootId, root.backendNodeId, entry.type, entry.capture);
      cohorts.set(cohort, (cohorts.get(cohort) ?? 0) + 1);
      let receiver, suffix;
      const edge = (n, dest, type, nameOrIndex) => ({ sourceId: nodes[n + ni], targetId: nodes[dest + ni], type, nameOrIndex });
      if (nodeName(fn) === 'native_bind') {
        receiver = uniqueSlot(fn, 'internal', 'bound_this');
        if (receiver === null) continue;
        suffix = [edge(fn, receiver, 'internal', 'bound_this')];
      } else {
        const ctx = uniqueSlot(fn, 'internal', 'context');
        if (ctx === null || nodeType(ctx) !== 'object' || !/^system \/ Context(?: \/ scope @\d+)?$/.test(nodeName(ctx))) continue;
        receiver = uniqueSlot(ctx, 'context', 'this');
        if (receiver === null) continue;
        suffix = [edge(fn, ctx, 'internal', 'context'), edge(ctx, receiver, 'context', 'this')];
      }
      const targetId = nodes[receiver + ni];
      if (nodeType(receiver) !== 'object' || !targetIds.has(targetId)) continue;
      const registration = { rootId: root.rootId, backendNodeId: root.backendNodeId, eventType: entry.type, capture: entry.capture, originalHandlerId: entry.handlerId };
      const witness = { cohort, registration, suffix, targetId };
      witnesses.set(key(cohort, entry.handlerId, suffix), witness);
    }
  }
  return { witnesses, cohorts };
}
