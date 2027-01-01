import {discover,graphOf} from './graph.mjs';

const key=path=>JSON.stringify(path);
const addresses=frame=>new Map(frame.entries.map(e=>[key(e.path),e.id]));

// Only a changed binding at a stable service position is eligible. Track
// later aliases anywhere in the visible catalog, including pool/free lists.
export function changes(frames,paths){
  const groups=new Map();
  for(const [i,opened] of frames.entries()){
    if(opened.stage!=='open'||!opened.cycle)continue;
    const before=frames[i-1],after=frames[i+1];
    if(before?.stage!=='before'||after?.stage!=='returned'||before.cycle!==opened.cycle||
        after.cycle!==opened.cycle)throw Error('Incomplete observation cycle');
    const start=addresses(before),end=addresses(after);
    for(const e of opened.entries){
      const name=key(e.path);
      if(start.get(name)===e.id||end.get(name)===e.id)continue;
      if(!groups.has(name))groups.set(name,{path:e.path,kind:e.kind,observations:[]});
      const prior=frames.slice(0,i).some(f=>f.entries.some(item=>item.id===e.id));
      const visible=frames.slice(i+1).some(f=>f.entries.some(item=>item.id===e.id));
      const path=paths[e.slot];
      const alive=path?.status==='collected'?false:path?.id?true:null;
      groups.get(name).observations.push({cycle:opened.cycle,identity:e.id,
        heapId:path?.id,slot:e.slot,alive,prior,visible});
    }
  }
  return [...groups.values()];
}

export function replay(graph){
  const chains=discover(graph);
  return {basis:'archived-fragments',evidence:chains.length?'structural':'insufficient',
    chains,scope:'仅凭存活图的重复捕获提出线索。无法确定实际替换轮次或保留是否合法。'};
}

export function analyze(frames,paths){
  const chains=discover(graphOf(paths));
  const limited=frames.some(f=>f.limited||f.unavailable);
  const tracks=changes(frames,paths).map(({path,kind,observations})=>{
    const ids=observations.map(x=>x.heapId);
    const live=observations.filter(x=>x.alive).length;
    const item={path,kind,cycles:observations.map(x=>x.cycle),live,observations};
    const reason=limited?'limited':observations.some(x=>x.prior)?'reused-or-preexisting':
      observations.some(x=>x.visible)?'visible-elsewhere':
      observations.length<3||observations.some(x=>x.alive===null)?'insufficient':
      !live?'released':live<3?'partial-retention':null;
    if(reason)return {...item,reason};
    for(const [i,chain] of chains.entries()){
      for(const capture of chain.captures){
        const depths=ids.map(id=>capture.samples.find(s=>s.id===id)?.depth);
        if(depths.every((d,j)=>d!==undefined&&(!j||d<depths[j-1]))){
          return {...item,reason:'identity-and-history',chain:i,depths};
        }
      }
    }
    return {...item,reason:'persistence-only'};
  });
  const candidates=tracks.filter(t=>t.reason==='identity-and-history').map(t=>({
    position:t.path,cycles:t.cycles,live:t.live,depths:t.depths,history:chains[t.chain].motif
  }));
  return {basis:'service-transitions',limited,skipped:frames.reduce((n,f)=>n+(f.skipped??0),0),
    evidence:candidates.length?'identity-and-history':limited?'insufficient':'no-correlated-candidate',
    candidates,tracks,chains,scope:'退出候选仅供核对。弱引用存活和回调深度都不能证明业务要求释放。'};
}
