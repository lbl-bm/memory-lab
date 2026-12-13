import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync,mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { file,seal } from '../../src/experiment/io.mjs';
import { local,cases,review } from './replay.mjs';
import { verify } from './verify.mjs';

mkdirSync(file('runs'),{recursive:true});
const dir=mkdtempSync(join(file('runs'),'flow-'));
console.log(dir);
const items=cases();
for(const [i,{input}] of items.entries()){
  const child=spawnSync(process.execPath,['--max-old-space-size=384',local('cli.mjs'),'scan','--stdin'],
    {cwd:dir,env:{TZ:'UTC'},input:JSON.stringify(input),encoding:'utf8',timeout:20000,maxBuffer:2*1024*1024});
  assert.equal(child.status,0,child.error?.message ?? child.stderr.slice(-600));
  assert.equal(child.stderr,'');
  seal(dir,'packet-'+i,JSON.parse(child.stdout));
}
seal(dir,'review',review(dir,items));
console.log(JSON.stringify(verify(dir)));
