import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const [dest,root='runs',inputs='runs']=process.argv.slice(2);
if(!dest)throw Error('Usage: audit.mjs NEW_OUTPUT [SCORE_PARENT] [CAPTURE_PARENT]');
await mkdir(resolve(dest));const json=async path=>JSON.parse(await readFile(path,'utf8'));
function inspect(heap,ids,requested){
  const {node_fields:n,edge_fields:e,node_types:nt,edge_types:et}=heap.snapshot.meta;
  const id=n.indexOf('id'),cnt=n.indexOf('edge_count'),ei=e.indexOf('type'),label=e.indexOf('name_or_index'),to=e.indexOf('to_node');
  const present=new Set(),slots=new Set();let cursor=0;
  for(let i=0;i<heap.nodes.length;i+=n.length){
    const source=heap.nodes[i+id],end=cursor+heap.nodes[i+cnt]*e.length;
    if(ids.has(source))present.add(source);
    if(requested.has(source))for(let j=cursor;j<end;j+=e.length){
      const type=et[ei][heap.edges[j+ei]],key=heap.strings[heap.edges[j+label]],target=heap.nodes[heap.edges[j+to]+id];
      if(type==='context'||type==='internal')slots.add(JSON.stringify([source,type,key,target]));
    }
    cursor=end;
  }
  return {present,slots};
}
const cases=[];
for(const part of ['dev','held','confirm']){
  const {sets}=await json(join(root,'eval-'+part,'results.json'));
  for(const s of sets)for(const r of s.rows){
    const item={batch:s.name,id:r.id,guard:r.r11?.paired?.reason??null,paths:[]};cases.push(item);
    const transitions=r.r11?.paired?.transitions??[];
    for(const arm of ['usual','reference']){
      const dir=join(inputs,s.name,r.id,arm),ser=await json(join(dir,'series.json')),p=await json(join(dir,'protocol.json'));
      const used=transitions.filter(t=>t[arm+'Receiver']!==null&&t[arm+'Suffix']);
      if(!used.length)continue;
      const ids=new Set(used.map(t=>t[arm+'Receiver'])),sources=new Set(used.flatMap(t=>t[arm+'Suffix'].map(e=>e.sourceId)));
      const obs=new Map(used.map(t=>[t,[]]));
      const stages=[p.ready,...ser.points.slice(1).map((v,i)=>({...ser.listenerInventory.checkpoints[i+1],path:v.path}))];
      for(const stage of stages){
        const {present,slots}=inspect(await json(join(dir,stage.path)),ids,sources);
        for(const t of used){
          const owner=stage.before[p.scopeKeys.indexOf(t.scope)],reg=e=>e.type===t.event&&e.capture===t.capture&&e.handlerId===t[arm+'Handler'];
          const original=owner.entries.some(reg),also=stage.after[p.scopeKeys.indexOf(t.scope)].entries.some(reg);
          assert.equal(original,also);const suffix=t[arm+'Suffix'].every(e=>slots.has(JSON.stringify([e.sourceId,e.type,e.nameOrIndex,e.targetId])));
          obs.get(t).push({registered:original,receiverPresent:present.has(t[arm+'Receiver']),suffix});
        }
      }
      for(const [t,points] of obs){
        assert.ok(points[0].registered&&points[0].receiverPresent&&points[0].suffix);
        for(const [i,st] of (t[arm]??[]).entries()){
          if(st==='same-registration-and-receiver')assert.ok(points[i+1].registered&&points[i+1].suffix&&points[i+1].receiverPresent);
          if(st==='absent-at-owner')assert.equal(points[i+1].registered,false);
        }
        item.paths.push({arm,scope:t.scope,event:t.event,site:t.site,receiver:t[arm+'Receiver'],handler:t[arm+'Handler'],contrast:t.status,points});
      }
    }
  }
}
await writeFile(join(dest,'results.json'),JSON.stringify(cases,null,2)+'\n',{flag:'wx'});
console.log('case captures',cases.length,'independently checked arm paths',cases.reduce((a,r)=>a+r.paths.length,0));
