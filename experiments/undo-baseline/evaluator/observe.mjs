import assert from 'node:assert/strict';
import { join } from 'node:path';
import { read,hash } from '../../../src/experiment/io.mjs';
import { buildIncomingIndex } from '../../../src/incoming-index.mjs';
import { name } from '../setup.mjs';

function physical(path,ids) {
  const graph=buildIncomingIndex(read(path));
  function has(id) {
    try {graph.describeNode(id); return true;}
    catch(e){if(e.code==='target-not-found') return false;throw e;}
  }
  const edge=(a,type,k,b)=>[...graph.incomingEdges(b)].some(e=>
    e.source.id===a && e.type===type && e.nameOrIndex===k);
  const states=ids.records.map(({plugin,view})=>({plugin:has(plugin),view:has(view)}));
  const paths=[];
  for(const [i,{array,item,map}] of ids.history.entries()){
    const key=i?'redoStack':'undoStack';
    assert.ok(edge(ids.owner,'property',key,array));
    assert.ok(edge(array,'element',0,item));
    assert.ok(edge(item,'property','meta',map));
    assert.equal(graph.describeNode(map).name,'Map');
    for(const [index,{plugin,view}] of ids.records.entries()){
      if(!states[index].plugin) continue;
      const slots=[...graph.incomingEdges(plugin)].filter(e=>e.type==='internal' &&
        /^\d+$/.test(e.nameOrIndex) && edge(map,'internal','table',e.source.id));
      assert.ok(slots.length<=1);
      if(!slots.length)continue;
      assert.ok(edge(plugin,'property','_view',view));
      paths.push([ids.owner,key,array,0,item,'meta',map,'table',slots[0].source.id,slots[0].nameOrIndex,plugin,'_view',view]);
    }
  }
  return {states,paths};
}

export function observe(c) {
  const get=n=>join(c.dir,n+'.json');
  assert.deepEqual(['observed','bare'].map(n=>hash(get(n))),c.seal);
  const {ids,proofs,...checks}=read(get('observed'));
  const bare=read(get('bare'));
  const evidence=[];
  for(const [i,p] of proofs.entries()){
    const {state,...h}=p;
    assert.deepEqual(h,c.context.heaps[i]);
    const path=join(c.dir,name(p.phase,p.cycle));
    assert.equal(hash(path),h.sha256);
    if([0,4,5].includes(i))evidence.push({i,hash:h.sha256,...physical(path,ids)});
  }
  const observations={...checks,proofs:proofs.map(({phase,cycle,state})=>({phase,cycle,state}))};
  const {ids:unused,...withoutInspector}=bare;
  assert.deepEqual(observations,withoutInspector,'Probe-off behavior or identity differs');
  return {epoch:c.context.epoch,ids,evidence,observations,probeParity:true};
}
