import { primary } from './receipts.mjs';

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

export function evidence(r) {
  const {display,q,meta,probe,facts,id}=r;
  const top=(probe?.prediction.top??[]).map(g=>{
    const site=k=>probe.sources[k].file+':'+probe.sources[k].line;
    return {write:site(g.site),holder:site(g.holdingSite),subjects:g.instances.map(x=>x.label)};
  });
  const slots=facts.map((f,i)=>{
    const slot=q?.slots[i];
    const matches=slot?.id && display?display.filter(g=>g.some(x=>x.id===slot.id)):[];
    return {label:f.label,primary:primary(id,f),role:f.role,alive:f.alive,
      heapId:slot?.id??null,endpoint:matches.some(g=>g.at(-1).id===slot.id),appears:matches.length>0,
      marked:matches.some(g=>g.some(x=>x.id===slot.id && x.leaked)),usable:route(slot),
      joins:joins(slot,meta),blamed:top.some(t=>t.subjects.includes(f.label))};
  });
  return {slots,top};
}

export function timing(r) {
  const a=r.offline?.detection,b=r.offline?.query;
  const browser=r.ms;
  return {browser,capture:r.meta.shots.reduce((ms,s)=>ms+s.ms,0),bridge:r.meta.bridgeMs,
    bytes:r.meta.shots.reduce((n,s)=>n+s.bytes,0),defaultMs:a?.ms??0,queryMs:b?.ms??0,
    throughDefault:browser+(a?.ms??0),throughQuery:browser+(a?.ms??0)+(b?.ms??0),
    workerPeakKiB:Math.max(a?.maxRssKiB??0,b?.maxRssKiB??0)||null};
}
export function median(values) {
  const sorted=values.filter(v=>v!==null).sort((a,b)=>a-b);
  const i=Math.floor(sorted.length/2);
  if (!sorted.length) return null;
  return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;
}
export function costs(group) {
  const all=Object.fromEntries(['baseline','B','C','D'].map(arm=>[arm,group.filter(r=>r.arm===arm)
    .sort((a,b)=>a.rep-b.rep).map(r=>r.error?null:timing(r))]));
  const paired=(a,b,key)=>all[a].map((v,i)=>v && all[b][i]?v[key]-all[b][i][key]:null);
  const summary=Object.fromEntries(Object.entries(all).map(([arm,list])=>{
    const complete=list.filter(Boolean);
    const med=key=>median(complete.map(x=>x[key]));
    return [arm,{n:complete.length,browser:med('browser'),capture:med('capture'),bridge:med('bridge'),defaultMs:med('defaultMs'),
      queryMs:med('queryMs'),throughDefault:med('throughDefault'),throughQuery:med('throughQuery'),
      bytes:med('bytes'),workerPeakKiB:Math.max(0,...list.map(x=>x?.workerPeakKiB??0))||null}];
  }));
  return {summary,pairedMs:{CminusBaseline:paired('C','baseline','browser'),
    BminusBaseline:paired('B','baseline','throughQuery'),DminusBbrowser:paired('D','B','browser'),
    DminusB:paired('D','B','throughQuery'),DminusC:paired('D','C','throughQuery')}};
}
