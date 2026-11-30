import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {invoke,save,hash,root} from './eval-tools.mjs';
const [dst,engines,rawArg='runs/r13-local']=process.argv.slice(2),out=resolve(dst);await mkdir(out);
const rows=[];
for(const [key,series] of [['historical',resolve(root,'../memory-lab-retention-quality/runs/quality-v1/A01/series.json')],['fresh',resolve(rawArg,'r13-a/F1/usual/series.json')]]){
 for(const rank of [false,true]){const values={};
  for(const m of ['r4','r11','strict12','local13']){
   const x=await invoke(engines,m,series,null,join(out,key+'-'+rank+'-'+m),rank);assert.ok(x.report,x.error);
   const r={...x.report};delete r.resources;values[m]={json:hash(r),markdown:x.markdownHash,exit:x.exit};
  }rows.push({key,rank,values,identical:Object.values(values).every(v=>hash(v)===hash(values.r4))});
 }
}
await save(join(out,'results.json'),rows);console.log(rows.map(r=>r.identical));
