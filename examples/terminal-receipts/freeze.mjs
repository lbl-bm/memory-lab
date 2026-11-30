import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
const [out='examples/terminal-receipts/inputs.json',base='runs']=process.argv.slice(2);
const root=resolve(base),planBytes=await readFile('examples/terminal-receipts/plan.json'),plan=JSON.parse(planBytes),windows=[],sets={};
const epochs=new Set(),builds=new Map();
for(const rep of ['a','b'])for(const flag of ['on','off']){
  const set=rep+'-'+flag,dir=join(root,set),bytes=await readFile(join(dir,'freeze.json')),f=JSON.parse(bytes);
  assert.equal(f.rep,rep);assert.equal(f.flag,flag);assert.equal(f.planSha256,sha(planBytes));assert.equal(f.cases.length,20);
  sets[set]=sha(bytes);const names=new Set();
  for(const row of f.cases){
    assert.ok(!names.has(row.name)&&!epochs.has(row.epoch));names.add(row.name);epochs.add(row.epoch);
    assert.equal(row.status,'frozen',row.name+' '+row.error);assert.deepEqual(row.positive,plan.cases[row.mode]);
    assert.equal(row.name,row.family+'-'+row.mode);assert.ok(['abort','stream'].includes(row.family));if(builds.has(row.family))assert.equal(builds.get(row.family),row.build);builds.set(row.family,row.build);
    const sub=join(dir,row.name),paths={...row.files,'capture.json':sha(await readFile(join(sub,'capture.json')))};
    for(const [n,h] of Object.entries(paths))assert.equal(sha(await readFile(join(sub,n))),h,sub+'/'+n);
    assert.equal(Object.keys(paths).filter(n=>n.endsWith('.heapsnapshot')).length,5);
    windows.push({set,rep,flag,name:row.name,family:row.family,mode:row.mode,epoch:row.epoch,positive:row.positive,paths,build:row.build,
      browser:row.browser.product,v8:row.browser.jsVersion});
  }
}
const old=await readFile('../memory-lab-aba-ownership/examples/aba-ownership/results.json');assert.equal(sha(old),plan.counterexample.reportSha256);
assert.deepEqual(JSON.parse(old).rows.filter(r=>r.counterfactual).map(r=>r.input.seriesSha256).sort(),[...plan.counterexample.instances].sort());
await save(out,{planSha256:sha(planBytes),r16:sha(old),sets,builds:Object.fromEntries(builds),windows});console.log(windows.length,'frozen windows');
