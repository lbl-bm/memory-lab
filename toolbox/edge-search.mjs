// Only used while the final MemLab graph is resident. edgeIndex is unique
// inside this snapshot, including parallel edges with the same label.
export const limits={edges:24000,nodes:6000,depth:100,alternatives:3};
export const conditional=name=>/part of key|weakmap|weakset|ephemeron/i.test(name);

function allowed(from,type,name,to){
  if(conditional(name)||/^(WeakMap|WeakSet|WeakRef)$/.test(from.name))return false;
  if(type==='property'||type==='element')return name!=='__proto__'&&from.type!=='synthetic';
  if(type==='context')return /Context\b/.test(from.name);
  if(type!=='internal')return false;
  if(name==='context')return from.type==='closure'&&/Context\b/.test(to.name);
  if(name==='previous')return /Context\b/.test(from.name)&&/Context\b/.test(to.name);
  if(['bound_this','bound_function'].includes(name))return from.type==='closure';
  if(name==='table')return /^(Map|Set)$/.test(from.name)&&to.type==='array';
  // A numbered internal slot is only followed back through a strong
  // collection's table edge (checked on the next step).
  return from.type==='array'&&/^\d+$/.test(name);
}

export function edgeAt(path,i){
  const {id,to}=path[i];
  return {index:to.index,from:id,type:to.type,name:to.name,to:to.id};
}

export function referenceIndex(path){
  // Prefer the actual subscription slot to shared service/context links.
  for(const kind of ['callback','entry','field','capture']){
    for(let i=path.length-2;i>=0;i--){
      const {type,name}=path[i].to;
      if(kind==='callback'&&path[i+1].type==='closure'&&type==='element')return i;
      if(kind==='entry'&&(type==='element'&&path[i].type!=='native'||
        type==='internal'&&/^\d+$/.test(name)&&path[i].type==='array'))return i;
      if(kind==='field'&&type==='property')return i;
      if(kind==='capture'&&type==='context')return i;
    }
  }
  return -1;
}

// Work backwards from the same target. Roots are the declared graph boundary,
// never arbitrary shared holders. A found witness stays in worker memory.
export function remaining(target,roots,excluded,budget=limits){
  if(!roots.size)return {status:'unknown',reason:'no-roots',edges:0,unsupported:0};
  const queue=[target],seen=new Map([[target.id,{depth:0}]]);
  let edges=0,reason,unsupported=0,root;
  for(let at=0;at<queue.length&&!root&&reason!=='edge-budget'&&reason!=='node-budget';at++){
    const node=queue[at],entry=seen.get(node.id);
    node.forEachReferrer(edge=>{
      if(edges>=budget.edges){reason='edge-budget';return {stop:true};}
      edges++;
      if(excluded.has(edge.edgeIndex)||edge.type==='weak')return;
      const from=edge.fromNode;
      if(seen.has(from.id))return;
      const type=edge.type,name=String(edge.name_or_index);
      if(!allowed(from,type,name,node)||node.type==='array'&&entry.to?.type==='internal'&&
        !(type==='internal'&&name==='table'&&/^(Map|Set)$/.test(from.name))){
        unsupported++;
        return;
      }
      if(entry.depth>=budget.depth){reason='depth-budget';return;}
      if(seen.size>=budget.nodes){reason='node-budget';return {stop:true};}
      const to={type,name:name.slice(0,160),id:node.id,index:edge.edgeIndex};
      seen.set(from.id,{to,depth:entry.depth+1});
      queue.push(from);
      if(roots.has(from.id)){
        root=from;
        return {stop:true};
      }
    });
  }
  const stats={edges,unsupported};
  if(!root)return reason?{status:'unknown',reason,...stats}:{status:'none',...stats};
  const path=[];
  for(let id=root.id;id!==undefined;){
    const {to}=seen.get(id);
    path.push({id,to});
    id=to?.id;
  }
  return {status:'found',path,...stats};
}

// Use the observed main branch as a hypothesis, never as an interpretation
// of the patch. Later witnesses must avoid ALL previously selected edges.
export function searchBranches(heap,roots,path,describe,budget=limits){
  const first=referenceIndex(path);
  if(first<0||!Number.isInteger(path[first].to.index))return {status:'unknown',reason:'no-specific-edge'};
  const cut=edgeAt(path,first);
  const cuts=new Set([cut.index]),alternatives=[];
  let edges=0,unsupported=0,reason;
  for(let i=0;i<budget.alternatives;i++){
    const next=remaining(heap.getNodeById(path.at(-1).id),roots,cuts,{...budget,edges:budget.edges-edges});
    edges+=next.edges;
    unsupported+=next.unsupported;
    reason=next.reason;
    if(!next.path)break;
    const branch=next.path.map(p=>{
      const {type,name}=heap.getNodeById(p.id);
      return {...p,type,name:name.slice(0,128)};
    });
    // Prefer the diverging subscription over a deeper callback reached via
    // that subscription (there can be several downstream listeners).
    const sibling=branch.findIndex(n=>n.id===cut.from&&n.to?.type===cut.type);
    const at=sibling>=0?sibling:referenceIndex(branch);
    if(at<0){reason='no-specific-edge';break;}
    const edge=edgeAt(branch,at);
    cuts.add(edge.index);
    alternatives.push({...describe(branch,at),edge});
    if(i+1===budget.alternatives)reason='witness-limit';
  }
  return {status:alternatives.length?'found':reason?'unknown':'none',cut,edges,unsupported,reason,alternatives};
}
