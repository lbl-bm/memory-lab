// Lose path boundaries and slot order before discovery. Old heap fragments
// can still have sampling bias: stripping labels cannot recover missing edges.
export function graphOf(paths=[]){
  const nodes=new Map(),edges=new Map();
  for(const row of paths){
    if(row.status!=='observed-path')continue;
    for(const {id,type,name,to,definition} of row.path){
      const site=type==='closure'&&definition?
        [definition.file,definition.line,definition.column].join(':'):undefined;
      nodes.set(id,{id,type,site,context:type==='object'&&/^system \/ Context\b/.test(name)});
      if(!to||/part of key|weakmap|ephemeron/i.test(to.name))continue;
      if(!['context','property','element'].includes(to.type)&&!(to.type==='internal'&&to.name==='context'))continue;
      const e={from:id,to:to.id,type:to.type,key:String(to.name)};
      edges.set(JSON.stringify(e),e);
    }
  }
  return {nodes:[...nodes.values()].sort((a,b)=>a.id-b.id),
    edges:[...edges.values()].sort((a,b)=>a.from-b.from||a.to-b.to)};
}

// Look for distinct closures repeating the same sequence of definitions and
// capture edges. Ignore ambiguous forks and cycles (e.g. a fixed circular pool).
export function discover(graph){
  const nodes=new Map(graph.nodes.map(n=>[n.id,{...n,links:[]}]));
  for(const e of graph.edges){
    if(nodes.has(e.to))nodes.get(e.from)?.links.push({...e,node:nodes.get(e.to)});
  }
  const next=new Map(),contexts=new Map();
  for(const fn of nodes.values()){
    if(!fn.site)continue;
    const links=fn.links.filter(e=>e.type==='internal'&&e.key==='context'&&e.node.context);
    if(links.length!==1)continue;
    const ctx=links[0].node;
    contexts.set(fn.id,ctx);
    const handlers=ctx.links.filter(e=>e.type==='context'&&e.node.site);
    if(handlers.length===1){
      const e=handlers[0];
      next.set(fn.id,{to:e.to,key:e.key,signature:JSON.stringify([fn.site,e.key,e.node.site])});
    }
  }
  const matches=[];
  for(const start of next.keys()){
    const ids=[start],steps=[],seen=new Set(ids);
    let id=start;
    while(next.has(id)&&steps.length<100){
      const step=next.get(id);
      id=step.to;
      if(seen.has(id))break;
      seen.add(id);
      steps.push(step);
      ids.push(id);
    }
    if(next.has(id))continue;
    for(let period=1;period<=6;period++){
      let length=period;
      while(length<steps.length&&steps[length].signature===steps[length%period].signature)length++;
      if(length<period*2)continue;
      const motif=steps.slice(0,period).map((e,i)=>({definition:nodes.get(ids[i]).site,capture:e.key}));
      matches.push({motif,ids:ids.slice(0,length+1),repeats:Math.floor(length/period)});
      break;
    }
  }
  const used=new Set(),chains=[];
  for(const m of matches.sort((a,b)=>b.ids.length-a.ids.length)){
    if(m.ids.some(id=>used.has(id)))continue;
    m.ids.forEach(id=>used.add(id));
    // The same callback site can capture different generations of a data
    // object at a stable position. Do not require an object to be a path end.
    const branches=new Map();
    for(const [depth,id] of m.ids.entries()){
      const fn=nodes.get(id),context=contexts.get(id);
      if(!context)continue;
      const visit=(node,path,parents)=>{
        if(path.length>=4)return;
        for(const e of node.links){
          if(!path.length?e.type!=='context':!['property','element'].includes(e.type))continue;
          if(e.node.type!=='object'||e.node.context||parents.includes(e.to))continue;
          const fields=[...path,[e.type,e.key]],key=JSON.stringify([fn.site,fields]);
          if(!branches.has(key))branches.set(key,{definition:fn.site,fields,objects:new Map()});
          branches.get(key).objects.set(e.to,depth);
          visit(e.node,fields,[...parents,e.to]);
        }
      };
      visit(context,[],[context.id]);
    }
    const repeated=[...branches.values()].filter(v=>v.objects.size>=3&&new Set(v.objects.values()).size>=3);
    const data=repeated.filter(v=>!repeated.some(w=>w.definition===v.definition&&
      w.fields.length>v.fields.length&&v.fields.every(([type,key],i)=>
        w.fields[i][0]===type&&w.fields[i][1]===key)&&
      [...v.objects.values()].every(depth=>[...w.objects.values()].includes(depth))));
    chains.push({motif:m.motif,repeats:m.repeats,callbacks:m.ids.length,
      captures:data.map(v=>({definition:v.definition,fields:v.fields.map(([,k])=>k),
        samples:[...v.objects].map(([id,depth])=>({id,depth})).sort((a,b)=>a.depth-b.depth)}))});
  }
  return chains;
}
