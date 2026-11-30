import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [base='runs',out='examples/family-exchange/inputs.json']=process.argv.slice(2);
const root=resolve(base),plan=JSON.parse(await readFile('examples/family-exchange/plan.json')),rows=[];
for(const rep of ['a','b'])for(const kind of Object.keys(plan.cases)){
 const dir=join(root,rep,kind),pair=JSON.parse(await readFile(join(dir,'pair.json'))),files={};
 for(const arm of ['usual','reference']){
   const cap=JSON.parse(await readFile(join(dir,arm,'capture.json')));assert.equal(cap.run,pair.run);
   assert.equal(cap.heapCost?.byMethod['HeapProfiler.takeHeapSnapshot'].calls??0,arm==='usual'?8:0);
   for(const [name,digest] of Object.entries(cap.files)){assert.equal(sha(await readFile(join(dir,arm,name))),digest);files[arm+'/'+name]=digest;}
   files[arm+'/capture.json']=sha(await readFile(join(dir,arm,'capture.json')));
 }
 for(const name of ['pair.json','evaluation-only.json'])files[name]=sha(await readFile(join(dir,name)));
 rows.push({rep,kind,run:pair.run,files});
}
assert.equal(new Set(rows.map(x=>x.run)).size,18);
await save(out,{plan:sha(await readFile('examples/family-exchange/plan.json')),engine:'b60e4d3fa9ab29b4c1e0f53efa539eb34e5d6a04',preregistered:'f6927ede0504fa1cd7d6c3b93a45a4993a4619b0',
 original:sha(await readFile('examples/active-drain/inputs.json')),files:rows.reduce((a,x)=>a+Object.keys(x.files).length,0),rows});console.log('Locked',rows.length,'new paired inputs');
