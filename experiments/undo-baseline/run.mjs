import assert from 'node:assert/strict';
import { mkdirSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { file,read,seal } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { config } from './setup.mjs';
import { collect } from './collect.mjs';
import { jobs,analyze } from './engines.mjs';
import { code,verify } from './verify.mjs';
import { observe } from './evaluator/observe.mjs';
import { score } from './evaluator/score.mjs';

const root=file('runs');
mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'undo-'));
const temp=mkdtempSync(join(dir,'temp-'));
console.log(dir);
try {
  const record={code:code(),versions:{memory:read(file('package.json')).version,meta:read(file('node_modules/memlab/package.json')).version}};
  assert.deepEqual(record.versions,{memory:'0.1.0',meta:'2.0.6'});
  const trials=[];
  for(const v of config.variants) trials.push(await collect(temp,v));
  record.preflight=digest(trials.map(t=>[t.context,t.seal]));
  const packets=trials.map(t=>({context:t.context,seal:t.seal,runs:jobs.map(j=>analyze(temp,t,j))}));
  record.predictions=seal(dir,'predictions',packets);
  const keys=trials.map(t=>({...observe(t),seal:t.seal}));
  record.observations=seal(dir,'observations',keys);
  seal(dir,'seal',record);
  seal(dir,'review',score(packets,keys));
  const result=verify(dir);
  console.log(JSON.stringify(result));
  if(result.status!=='completed') process.exitCode=2;
} finally {rmSync(temp,{recursive:true,force:true});}
