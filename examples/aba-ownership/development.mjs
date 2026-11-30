import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {buildIncomingIndex} from '../../src/incoming-index.mjs';
import {save} from '../paired-lifecycle/collect.mjs';
const rows=[],json=async p=>JSON.parse(await readFile(p)),digest=b=>createHash('sha256').update(b).digest('hex');
const summary=e=>[e.source.id,e.type,e.nameOrIndex,e.target.id];
for(const rep of ['a','b'])for(const id of ['C1','C2','C3','C4','C5']){
  const path=resolve('../memory-lab-paired-entry/runs/r12-'+rep,id,'usual'),oracle=await json(join(path,'oracle.json')),series=await json(join(path,'series.json'));
  const stages=[];
  for(const file of ['ready-0.heapsnapshot','back-1.heapsnapshot','back-2.heapsnapshot','back-3.heapsnapshot','followup-3.heapsnapshot']){
    const b=await readFile(join(path,file)),heap=JSON.parse(b),idx=buildIncomingIndex(heap);
    const targets=oracle.labels.map(target=>{
      let incoming;try{incoming=[...idx.incomingEdges(target)];}catch(e){if(e.code==='target-not-found')return {target,present:false};throw e;}
      const registries=[],live=[];
      for(const e of incoming){
        if(e.type==='element')for(const parent of idx.incomingEdges(e.source.id)){
          if(parent.type==='property'&&parent.source.type==='closure')registries.push([summary(parent),summary(e)]);
        }
        // These label-guided lookups only audit the historical application's own
        // public workflow and implementation; this module is never loaded by the CLI.
        if(e.type==='property'&&e.nameOrIndex==='widget')for(const p of idx.incomingEdges(e.source.id)){
          if(p.type==='element'&&p.source.type==='object')live.push([summary(p),summary(e)]);
        }
      }
      return {target,present:true,registries,live,weakIncoming:incoming.filter(e=>e.type==='weak').length,
        opaqueOrTraversalOnly:incoming.filter(e=>!['element','property'].includes(e.type)).length};
    });
    const nf=heap.snapshot.meta.node_fields,det=nf.indexOf('detachedness');
    stages.push({file,sha256:digest(b),targets,roots:series.rootIds.map(r=>{const n=idx.describeNode(r);return {id:r,type:n.type,detachedness:det<0?null:heap.nodes[n.nodeOffset+det]};})});
  }
  rows.push({rep,id,labels:oracle.labels,presence:oracle.presence,business:oracle.registry,redraw:oracle.behavior,stages});
}
await save(process.argv[2],{role:'Scorer-only, unrestricted label-guided offline development investigation on historical ordinary heaps. Never a production search or budget claim.',rows});
