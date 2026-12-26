import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {buildInfo,read,root} from '../../toolbox/lib.mjs';
import {text} from '../agent-blind/study.mjs';

const next=process.env.MEMORY_LAB_STUDY==='evidence-next';
export const here=next?join(import.meta.dirname,'../evidence-next'):import.meta.dirname;
export const base=join(root,'runs',next?'evidence-next':'holdout');
const original=read(join(import.meta.dirname,'../oss-three/budget.json'));
export const budget=next?read(join(here,'budget.json')):original;
if(next)assert.deepEqual(budget,{...original,chrome:'159.0.8154.113'});
export const frozen='225a659f71cf97bfd48685f699ec8757e68e7913';
export function verifyFreeze(){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const entries=Array.from(text(join(import.meta.dirname,'protocol.md')).matchAll(/^\| ([^|]+?) \| ([0-9a-f]{40}) \|$/gm));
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
  assert.match(q,next?/^H1$/:/^(E1|T1|X1)$/);
  return join(base,q);
}
