// Non-scoring replay of the first G1 fixture, including the retained last generation.
import {cpSync,copyFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root,directory,read,save} from '../../toolbox/lib.mjs';
import {project} from '../../toolbox/run.mjs';
import {checkSession} from './check.mjs';
import {freezePlan} from './paths.mjs';
const input=join(root,'runs/holder-v2/G1'),out=directory(join(root,'runs/holder-v2'),'cache-');
console.log(out);
const key=read(join(input,'private/key.json'));
mkdirSync(join(out,'private'));mkdirSync(join(out,'public'));
for (const file of ['judge.mjs','old.json','fixed.json'])copyFileSync(join(input,'private',file),join(out,'private',file));
copyFileSync(join(input,'private/prototype/scenario.mjs'),join(out,'public/scenario.mjs'));
for(const sub of ['public/app','private/fixed-app']) {
  cpSync(join(input,sub),join(out,sub),{recursive:true,filter:f=>!f.endsWith('demo.js')});
  copyFileSync(join(input,'private/prototype/demo.js'),join(out,sub,'demo.js'));
}
const all=read(join(import.meta.dirname,'grid.json'));
const claims=freezePlan({format:all.format,claims:[
  ...all.claims.filter(c=>['active-column-tree','stock-visibility','factory'].includes(c.id)),
  {id:'previous-order',anchor:'element:inventory',
    path:['options','columnApi','columnModel','lastPrimaryOrder','@items','originalParent'],
    source:{file:'community-modules/core/src/ts/columns/columnModel.ts',line:3177}}
]},join(out,'public/app'));
save(join(out,'locked.json'),claims);
const rows=[];
for(const instrument of [false,true]) for(let round=1;round<=3;round++) for(const kind of ['old','fixed']) {
  const spec=project(join(out,'private',kind+'.json'));
  const {outcome:o}=await checkSession(spec,instrument?claims:null,out);
  assert.equal(o.script,key.initialWorkflow[kind].script);
  const row={...o,kind:kind==='old'?'before':'fixed',round,instrument};
  save(join(out,'row-'+rows.length+'.json'),row);
  rows.push(row);
  console.log(kind,round,instrument,o.summary.retained);
}
save(join(out,'results.json'),{id:'G1-cache',scope:'non-scoring',claims,rows});
