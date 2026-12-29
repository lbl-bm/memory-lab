import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {buildInfo,read,root} from '../../toolbox/lib.mjs';
import {text} from '../agent-blind/study.mjs';
import {checkCandidate,frozenVersion} from '../operation-identity/freeze.mjs';

const study=process.env.MEMORY_LAB_STUDY;
const next=study==='evidence-next';
export const refutation=study==='refutation';
export const pilot=refutation&&process.env.MEMORY_LAB_PILOT==='1';
export const ablation=refutation||study==='ablation';
export const joint=ablation||study==='joint';
export const ownership=joint||study==='ownership';
export const operation=ownership||study==='operation-identity';
export const calibration=ownership?'W0':'E1';
export const isCalibration=q=>joint?/^R[12]$/.test(q):q===calibration;
export const here=next||operation?join(import.meta.dirname,'..',study):import.meta.dirname;
export const base=join(root,'runs',next||operation?study:'holdout');
const original=read(join(import.meta.dirname,'../oss-three/budget.json'));
export const budget=next||operation?read(join(here,'budget.json')):original;
if(next||operation)assert.deepEqual(budget,{...original,chrome:'159.0.8154.113',arms:study==='ablation'?['A','B','C','D','E']:original.arms});
export const frozen='225a659f71cf97bfd48685f699ec8757e68e7913';
export function verifyFreeze(){
  assert.equal(process.versions.node,budget.node);
  if(operation)return; // Each question below selects its candidate or frozen version.
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const entries=Array.from(text(join(import.meta.dirname,'protocol.md')).matchAll(/^\| ([^|]+?) \| ([0-9a-f]{40}) \|$/gm));
  assert.equal(entries.length,5);
  for(const [,name,id] of entries){
    assert.equal(git('rev-parse',frozen+':'+name),id);
    assert.equal(git('status','--porcelain','--',name),'');
    assert.equal(git('rev-parse','HEAD:'+name),id);
  }
  assert.equal(buildInfo().digest,read(join(here,'../oss-three/results.json')).tool.digest);
}
export function ticket(id){
  assert.match(id,/^[a-f0-9]{12}$/);
  return join(base,'desks',id);
}
export function question(q,{archive=false}={}){
  assert.match(q,refutation?/^P[123]$/:ablation?/^K[123]$/:joint?/^[RJ][12]$/:ownership?/^W[012]$/:operation?/^(E1|N1|N2)$/:next?/^H1$/:/^(E1|T1|X1)$/);
  const dir=join(base,q);
  if(operation){
    const admission=join(dir,'admission.json');
    const version=existsSync(admission)?read(admission).version:null;
    if(isCalibration(q)){
      if(version!==null)checkCandidate(version,archive);
    }else{
      const frozen=frozenVersion();
      if(version!==null)assert.deepEqual(version,frozen);
    }
  }
  return dir;
}
export function fixtureKey(q){
  if(joint&&isCalibration(q))return join(here,'../ownership/fixtures','W'+q[1],'private/key.json');
  if(ownership&&q===calibration)return join(here,'../operation-identity/fixtures/N1/private/key.json');
  return join(operation&&q==='E1'?import.meta.dirname:here,'fixtures',q,'private/key.json');
}
