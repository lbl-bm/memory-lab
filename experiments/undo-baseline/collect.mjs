import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from '../../src/experiment/protocol.mjs';
import { hash,read } from '../../src/experiment/io.mjs';
import { build, config, local, name } from './setup.mjs';

export async function collect(root,v) {
  const dir=mkdtempSync(join(root,'capture-'));
  const bundle=await build(dir,v);
  for(const mode of ['capture','bare']){
    const p=spawnSync(process.execPath,['--expose-gc',local('capture.mjs'),mode],{cwd:dir,
      env:{TZ:config.runtime.timezone},timeout:config.budget.wallMs,encoding:'utf8'});
    assert.equal(p.status,0,p.error?.message || p.stderr.slice(-1200));
    assert.equal(p.stderr,'');
  }
  const {actions,proofs}=read(join(dir,'observed.json'));
  assert.deepEqual(proofs.map(h=>[h.phase,h.cycle]),config.checkpoints);
  const heaps=proofs.map(({phase,cycle,bytes,sha256})=>{
    const path=join(dir,name(phase,cycle));
    assert.equal(statSync(path).size,bytes);
    assert.equal(hash(path),sha256);
    return {phase,cycle,bytes,sha256};
  });
  const seal=['observed.json','bare.json'].map(n=>hash(join(dir,n)));
  const context={epoch:randomUUID(),bundle,actions:digest([config.workflow,actions,hash(local('capture.mjs'))]),
    runtime:config.runtime,v8:process.versions.v8,common:config.common,budget:config.budget,heaps};
  return {dir,context,seal};
}
