import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const [outArg,parent='runs',scores='runs/eval-fresh']=process.argv.slice(2);
if(!outArg)throw Error('Usage: verify-witness.mjs NEW_OUTPUT [CAPTURE_PARENT] [STOCK_RUNS]');
const out=resolve(outArg);await mkdir(out);
const json=async p=>JSON.parse(await readFile(p,'utf8')),all=[];
function inspect(heap,watched){
  const m=heap.snapshot.meta,n=m.node_fields,e=m.edge_fields,id=n.indexOf('id'),nt=n.indexOf('type'),ec=n.indexOf('edge_count');
  const et=e.indexOf('type'),to=e.indexOf('to_node'),name=e.indexOf('name_or_index'),nodeTypes=m.node_types[nt],edgeTypes=m.edge_types[et];
  const observed=new Map();let cursor=0;
  for(let i=0;i<heap.nodes.length;i+=n.length){
    const key=heap.nodes[i+id],end=cursor+heap.nodes[i+ec]*e.length;
    if(watched.has(key)&&nodeTypes[heap.nodes[i+nt]]==='object'){
      const children=new Set(),matched=new Set();observed.set(key,{children,matched});
      for(let j=cursor;j<end;j+=e.length){
        const target=heap.edges[j+to],type=edgeTypes[heap.edges[j+et]],label=type==='property'?heap.strings[heap.edges[j+name]]:heap.edges[j+name];
        if(nodeTypes[heap.nodes[target+nt]]!=='object'||!(type==='element'||type==='property'&&label!=='__proto__'))continue;
        const child=heap.nodes[target+id];children.add(child);
        for(const ref of watched.get(key).get(child)??[])if(ref.type===type&&(type==='element'||label===ref.nameOrIndex))matched.add(ref);
      }
    }
    cursor=end;
  }
  return observed;
}
for(const name of ['r10-primary','r10-repeat']){
  const scored=await json(join(scores,name,'scores.json'));
  for(const row of scored.rows){
    const folder=join(parent,name,row.id),series=await json(join(folder,'series.json')),watched=new Map(),proofs=[];
    for(const method of ['r4','r10']){
      const dir=join(scores,name,row.id,method),entries=(await readdir(dir)).filter(p=>p.startsWith('candidates-'));assert.equal(entries.length,1);
      const r=(await json(join(dir,entries[0],'candidates.json'))).retentionRanking;
      for(const a of r.ranked){
        assert.ok(series.rootIds.includes(a.rootId));assert.equal(a.observedPath.edges[0].sourceId,a.rootId);
        assert.equal(a.observedPath.edges.at(-1).targetId,a.nodeId);
        for(const [i,edge] of a.observedPath.edges.entries()){
          if(i)assert.equal(edge.sourceId,a.observedPath.edges[i-1].targetId);
          if(!watched.has(edge.sourceId))watched.set(edge.sourceId,new Map());
          const dest=watched.get(edge.sourceId);if(!dest.has(edge.targetId))dest.set(edge.targetId,[]);
          dest.get(edge.targetId).push(edge);
        }
        proofs.push({method,a,observed:[],counts:[]});
      }
    }
    for(const p of series.points)if(proofs.length){
      const observed=inspect(await json(join(folder,p.path)),watched);
      for(const proof of proofs){const {a}=proof;
        proof.observed.push(a.observedPath.edges.every(edge=>observed.get(edge.sourceId)?.matched.has(edge)));
        proof.counts.push(observed.get(a.holderId)?.children.size??null);
      }
    }
    all.push({name,id:row.id,proofs:proofs.map(({method,a,observed,counts})=>{
      assert.deepEqual(observed,a.observations);assert.deepEqual(counts,a.occupancy);
      return {method,id:a.nodeId,rank:a.rank,name:a.name,observed,counts,edges:a.observedPath.edges,checkpoint:a.observedPath.checkpoint};
    })});
  }
}
await writeFile(join(out,'results.json'),JSON.stringify(all,null,2)+'\n',{flag:'wx'});
console.log('verified case captures',all.length,'reported paths',all.reduce((n,r)=>n+r.proofs.length,0));
