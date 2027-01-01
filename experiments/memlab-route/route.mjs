export function route(slot) {
  if (!slot?.complete || slot.weak || slot.conditional || slot.path.length<2) return false;
  if (slot.path.at(-1).id!==slot.id || new Set(slot.path.map(n=>n.id)).size!==slot.path.length) return false;
  return slot.path.slice(0,-1).every(({to},i)=>to?.id===slot.path[i+1].id && to.type!=='weak' &&
    !/part of key|weakmap|ephemeron/i.test(to.name));
}

// Query-side handoff alone does not establish a runtime call site.
// Accept only an ordered pair from the very same registration and final heap.
export function joins(slot,meta) {
  if (!route(slot) || !meta.native || !meta.nativeIds) return [];
  const ids=slot.path.map(p=>p.id);
  const {native,nativeIds}=meta;
  return native.resources.flatMap(r=>{
    const wrapper=nativeIds[r.wrapperId],callback=nativeIds[r.callbackId];
    if (!wrapper || !callback || wrapper===callback || r.state!=='active') return [];
    const a=ids.indexOf(wrapper),b=ids.indexOf(callback);
    if (a<0 || b<=a || b>=ids.length-1) return [];
    const records=native.events.filter(e=>e.resourceId===r.id && e.outcome==='registered');
    if (records.length!==1) return [];
    const event=records[0];
    if (event.operation!==({interval:'setInterval',timeout:'setTimeout',listener:'addEventListener'})[r.kind]) return [];
    return [{registration:r.id,sequence:event.sequence,kind:r.kind,wrapper,callback,target:slot.id,
      certain:r.stateCertain,site:r.registrationSiteId,fires:r.fires}];
  });
}
