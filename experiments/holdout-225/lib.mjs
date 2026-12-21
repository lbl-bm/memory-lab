import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {buildInfo,read,root} from '../../toolbox/lib.mjs';
import {text} from '../agent-blind/study.mjs';

export const here=import.meta.dirname,base=join(root,'runs/holdout');
export const budget=read(join(here,'../oss-three/budget.json'));
export const frozen='225a659f71cf97bfd48685f699ec8757e68e7913';
export function verifyFreeze(){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const entries=Array.from(text(join(here,'protocol.md')).matchAll(/^\| ([^|]+?) \| ([0-9a-f]{40}) \|$/gm));
  assert.equal(entries.length,5);
  for(const [,name,id] of entries){
    assert.equal(git('rev-parse',frozen+':'+name),id);
    assert.equal(git('status','--porcelain','--',name),'');
    assert.equal(git('rev-parse','HEAD:'+name),id);
  }
  assert.equal(buildInfo().digest,read(join(here,'../oss-three/results.json')).tool.digest);
  assert.equal(process.versions.node,budget.node);
}
export function ticket(id){
  assert.match(id,/^[a-f0-9]{12}$/);
  return join(base,'desks',id);
}
export function question(q){
  assert.match(q,/^(E1|T1|X1)$/);
  return join(base,q);
}
