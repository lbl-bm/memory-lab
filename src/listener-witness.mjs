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
export function observeListenerReceivers(heap, roots, targetIds, { adapters = [], dispatchTargets = targetIds, inspectTable } = {}) {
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
  const starts = new Uint32Array(nodes.length / nw);
  for (let n = 0, e = 0; n < nodes.length; n += nw) {
    starts[n / nw] = e;
    if (wanted.has(nodes[n + ni])) offsetById.set(nodes[n + ni], n);
    e += nodes[n + ec] * ew;
  }
  // Ambiguous or differently typed fields leave this suffix unsupported.
  function uniqueSlot(n, type, name) {
    if (n === null || n === undefined) return null;
    const start = starts[n / nw], end = start + nodes[n + ec] * ew;
    let target = null;
    for (let e = start; e < end; e += ew) {
      if (edgeTypes[edges[e + et]] !== type || strings[edges[e + en]] !== name) continue;
      if (target !== null) return null;
      target = edges[e + to];
    }
    return target;
  }
  const id = n => nodes[n + ni];
  const edge = (n, dest, type, nameOrIndex) => ({sourceId:id(n), targetId:id(dest), type, nameOrIndex});
  function namedCount(n,type,name) {
    const base=starts[n/nw], end=base+nodes[n+ec]*ew;
    let count=0;
    for(let e=base;e<end;e+=ew)if(edgeTypes[edges[e+et]]===type && strings[edges[e+en]]===name)count++;
    return count;
  }
  function elements(n,limit) {
    const base=starts[n/nw],end=base+nodes[n+ec]*ew,out=[];
    if(nodes[n+ec]>limit+32)return null;
    for(let e=base;e<end;e+=ew){
      const t=edgeTypes[edges[e+et]];
      if(t==='weak'||t==='shortcut')return null;
      if(t==='element')out.push([edges[e+en],edges[e+to]]);
    }
    return out.length<=limit?out.sort((a,b)=>a[0]-b[0]):null;
  }
  const view={slot:uniqueSlot,type:nodeType,name:nodeName,id,edge,namedCount,elements};
  const expanders=adapters.map(create=>create(view));
  function receiverSuffix(fn, targets) {
    let receiver,suffix;
    if(nodeName(fn)==='native_bind'){
      receiver=uniqueSlot(fn,'internal','bound_this');
      if(receiver===null)return null;
      suffix=[edge(fn,receiver,'internal','bound_this')];
    }else{
      const ctx=uniqueSlot(fn,'internal','context');
      if(ctx===null||nodeType(ctx)!=='object'||!/^system \/ Context(?: \/ scope @\d+)?$/.test(nodeName(ctx)))return null;
      receiver=uniqueSlot(ctx,'context','this');
      if(receiver===null)return null;
      suffix=[edge(fn,ctx,'internal','context'),edge(ctx,receiver,'context','this')];
    }
    return nodeType(receiver)==='object'&&targets.has(id(receiver))?{targetId:id(receiver),suffix}:null;
  }
  const witnesses=new Map(),cohorts=new Map(),registered=new Set(),appCohorts=new Set();
  let recordsInspected=0,dispatchTruncated=false;
  for (const root of roots) {
    const owner=offsetById.get(root.rootId);
    if(owner===undefined||nodeType(owner)!=='native')return {reason:'registered-dom-owner-missing-from-heap'};
    for(const entry of root.entries){
      const fn=offsetById.get(entry.handlerId);
      if(fn===undefined)return {reason:'registered-original-missing-from-heap'};
      if(nodeType(fn)!=='closure')continue;
      const registration={rootId:root.rootId,backendNodeId:root.backendNodeId,eventType:entry.type,capture:entry.capture,originalHandlerId:entry.handlerId};
      const cohort=key(root.rootId,root.backendNodeId,entry.type,entry.capture);
      const nativeKey=key(cohort,entry.handlerId);
      if(expanders.length)registered.add(nativeKey);
      cohorts.set(cohort,(cohorts.get(cohort)??0)+1);
      const direct=receiverSuffix(fn,targetIds);
      if(direct)witnesses.set(key(cohort,entry.handlerId,direct.suffix),{cohort,registration,...direct});
      for(const expand of expanders){
        if(dispatchTruncated)break;
        const batch=expand({owner,fn,entry});
        if(!batch)continue;
        const {records,...proof}=batch,appCohort=key(nativeKey,proof.profile);
        recordsInspected+=records.length;
        if(recordsInspected>2048){dispatchTruncated=true;break;}
        if (inspectTable) inspectTable({view,registration,proof,records,receiver:fn=>receiverSuffix(fn,dispatchTargets)});
        appCohorts.add(appCohort);
        cohorts.set(appCohort,new Set(records.map(r=>id(r.fn))).size);
        for(const record of records){
          const application=receiverSuffix(record.fn,dispatchTargets);
          if(!application)continue;
          const dispatch={...proof,recordId:record.recordId,applicationHandlerId:id(record.fn),
            storage:[...proof.storage,{sourceId:proof.arrayId,targetId:record.recordId,type:'element',nameOrIndex:record.index},record.recordEdge]};
          // Array positions can shift after .off(). Recheck the same record's
          // membership and all stable identities at each sampled phase.
          const token=key(appCohort,proof.scriptId,proof.ownerProperty,proof.storeId,proof.eventsId,proof.arrayId,record.recordId,id(record.fn),application.suffix);
          witnesses.set(token,{cohort:appCohort,nativeKey,registration,dispatch,...application});
        }
      }
    }
  }
  if(dispatchTruncated){
    for(const [token,w] of witnesses)if(w.dispatch)witnesses.delete(token);
    for(const c of appCohorts)cohorts.delete(c);
  }
  return {witnesses,cohorts,registered,dispatchTruncated};
}
