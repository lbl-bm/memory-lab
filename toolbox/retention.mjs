// One report = one final heap. A slot is a WeakRef index, never a heap ID.
// Companion and warm-up objects cannot be counted as retiring generations.
export function exits(report) {
  const rows=[];
  const add=(fact,kind)=>{
    if(!/^return-\d+$/.test(fact.phase)||typeof fact.alive!=='boolean')return;
    const trace=report.heap?.paths[fact.slot];
    const path=fact.alive&&trace?.status==='observed-path'&&trace.path?.at(-1)?.id===trace.id?
      trace.path:null;
    const writes=kind==='target'?report.probe?.top?.filter(w=>w.instances.includes(fact.label)):[];
    rows.push({kind,slot:fact.slot,cycle:Number(fact.phase.slice(7)),alive:fact.alive,
      expectation:report.lifetime?.[kind]??(kind==='target'?'release':'candidate'),
      path,registrations:path?trace.registrations??[]:[],writes:writes??[],
      search:trace?.search,tag:fact.tag});
  };
  for(const [facts,kind] of [[report.facts,'target'],[report.related,'related']]){
    for(const f of facts??[])if(f.role==='retired'&&f.ended)add(f,kind);
  }
  for(const round of report.dom){
    for(const node of round.slots){
      if(node.detached===true&&(!node.alive||node.connected===false))add({...node,phase:round.phase},'dom');
    }
  }
  const targets=rows.filter(r=>r.kind==='target');
  for(const r of rows){
    if(r.kind==='target')continue;
    const target=targets.find(t=>t.cycle===r.cycle);
    if(!target?.path||!r.path)continue;
    const ids=new Set(target.path.map(n=>n.id));
    if(r.path.some(n=>n.id===target.path.at(-1).id))r.link='target-on-path';
    else if(ids.has(r.path.at(-1).id))r.link='candidate-on-target-path';
    else {
      // A common Window, document or VM context conveys no ownership.
      const common=r.path.findLast(n=>ids.has(n.id)&&n.type==='object'&&
        !/^(Window|Object$|global|system \/)/.test(n.name)&&['element','property'].includes(n.to?.type));
      if(common)r.link='shared-holder';
    }
  }
  return rows;
}

export function generations(rows) {
  const counts={};
  for(const r of rows){
    const item=counts[r.kind]??={expectation:r.expectation,cycles:[],alive:0,released:0};
    if(!item.cycles.includes(r.cycle))item.cycles.push(r.cycle);
    item[r.alive?'alive':'released']++;
  }
  return counts;
}
