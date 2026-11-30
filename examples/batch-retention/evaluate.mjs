import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,lookupOracle,call} from './score.mjs';
const [rootArg='runs',outArg='runs/scored',manifest='examples/batch-retention/inputs.json']=process.argv.slice(2);
const root=resolve(rootArg),out=resolve(outArg),lock=await json(manifest),rows=[];
for(const [i,win] of lock.rows.entries()){
  const dir=join(root,win.rep,win.id),target=join(out,win.rep,win.id);await mkdir(target,{recursive:true});
  try{const old=await json(join(target,'score.json'));assert.equal(old.input,win.files['series.json']);rows.push(old);continue;}
  catch(e){if(e.code!=='ENOENT')throw e;}
  for(const f of ['series.json','extended.json','oracle.json'])assert.equal(sha(await readFile(join(dir,f))),win.files[f]);
  const oracle=await lookupOracle(dir,win),row={rep:win.rep,id:win.id,family:win.family,mode:win.mode,input:win.files['series.json'],extendedInput:win.files['extended.json'],oracle,outputs:{}};
  for(const [j,desc] of ['series','extended'].entries()){
    const names=['r4','r17','conservative','structural'],start=(i+j)%4,methods={};
    for(const name of [...names.slice(start),...names.slice(0,start)]){
      const result=await call(name,join(dir,desc+'.json'),join(target,desc,name),oracle.targets);
      methods[name]=result;
    }
    row.outputs[desc]=methods;
  }
  await save(join(target,'score.json'),row);rows.push(row);console.log(win.rep,win.id,Object.values(row.outputs.series).map(m=>m.status).join('/'));
}
await save(join(out,'scores.json'),rows);
if(rows.some(row=>Object.values(row.outputs).some(set=>Object.values(set).some(r=>r.status!=='produced'))))process.exitCode=1;
