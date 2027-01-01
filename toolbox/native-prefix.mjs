// MemLab can choose a shorter ephemeron route to a wrapper that is *also*
// registered on a live native event target. Replace only the rejected prefix,
// using real edges from this heap. Never upgrade the weak/conditional edge.
import {route} from '../experiments/memlab-route/route.mjs';
import {conditional} from './edge-search.mjs';

export function nativePrefix(row,heap,roots,registrations,edge){
  const at=row.path.findIndex(p=>registrations.some(r=>r.callback===p.id));
  if(at<1||at>=row.path.length-1)return;
  const tail=row.path.slice(at);
  if(tail.some(p=>p.to?.type==='weak'||conditional(p.to?.name)))return;
  const callback=heap.getNodeById(tail[0].id);
  const seen=new Set(tail.map(p=>p.id)),queue=[{node:callback,prefix:[]}];
  let visits=0;
  for(const {node,prefix} of queue){
    if(prefix.length>=16)continue;
    for(const incoming of node.referrers){
      if(++visits>512)return;
      const from=incoming.fromNode;
      if(incoming.type!=='element'||from.type!=='native'||seen.has(from.id))continue;
      seen.add(from.id);
      const to={...edge(incoming,node),index:incoming.edgeIndex};
      const next=[{id:from.id,to},...prefix];
      if(roots.has(from.id)&&/^Window\b/.test(from.name)){
        const host=next.some(n=>/^(HTMLDocument|Document)\b/.test(heap.getNodeById(n.id).name))?'document':'window';
        if(!registrations.some(r=>r.callback===callback.id&&r.target===host))continue;
        if(!next.some(n=>/EventListener/.test(heap.getNodeById(n.id).name)))continue;
        const path=[...next,...tail];
        const result={...row,path,weak:false,conditional:false};
        if(path.length<=100&&route(result))return {...result,nativeReplacement:{
          callback:callback.id,discarded:row.path.slice(0,at),weak:row.weak,conditional:row.conditional}};
      }
      queue.push({node:from,prefix:next});
    }
  }
}
