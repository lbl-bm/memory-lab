import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json} from './cli-score.mjs';
const [rootArg='runs',out='runs/inputs.json']=process.argv.slice(2),root=resolve(rootArg),plan=await json('examples/active-drain/plan.json'),rows=[];
for(const rep of ['a','b'])for(const family of ['download','indexeddb'])for(const kind of Object.keys(plan.cases)){
 const name=family+'-'+kind,dir=join(root,rep,name),pair=await json(join(dir,'pair.json')),files={};
 for(const who of ['usual','reference']){
  const cap=await json(join(dir,who,'capture.json'));assert.equal(cap.run,pair.run);assert.equal(cap.heapCount,who==='usual'?6:0);
  assert.equal(cap.heapCost?.byMethod?.['HeapProfiler.takeHeapSnapshot']?.calls??0,who==='usual'?8:0);
  assert.ok(!Object.keys(cap.localCost.byMethod).some(k=>k.startsWith('HeapProfiler.')));
  for(const [k,digest] of Object.entries(cap.files)){assert.equal(sha(await readFile(join(dir,who,k))),digest);files[who+'/'+k]=digest;}
  files[who+'/capture.json']=sha(await readFile(join(dir,who,'capture.json')));
 }
 for(const k of ['pair.json','evaluation-only.json'])files[k]=sha(await readFile(join(dir,k)));
 rows.push({rep,family,kind,name,run:pair.run,files});
}
assert.equal(new Set(rows.map(r=>r.run)).size,36);
await save(out,{version:1,preregistered:'f6f16e7',engine:'46648e5081eb18c020de2828230fbcaba8737b52',plan:sha(await readFile('examples/active-drain/plan.json')),files:rows.reduce((n,r)=>n+Object.keys(r.files).length,0),rows});
console.log(rows.length,'pairs frozen');
