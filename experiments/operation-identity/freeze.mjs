import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {buildInfo,fingerprint,read,root,save} from '../../toolbox/lib.mjs';

const study=process.env.MEMORY_LAB_STUDY;
const refutation=study==='refutation';
const ablation=refutation||study==='ablation',joint=ablation||study==='joint',ownership=joint||study==='ownership';
const here=ownership?join(import.meta.dirname,'..',study):import.meta.dirname;
const file=join(here,'frozen.json');
const scripts=[
  'experiments/operation-identity/observe.mjs','experiments/operation-identity/study.mjs',
  'experiments/operation-identity/audit.mjs','experiments/operation-identity/locator.md',
  'experiments/operation-identity/protocol.md',
  'experiments/operation-identity/freeze.mjs','experiments/holder-v2/paths.mjs',
  ...['desk','run','stage','controls','lib','blind','assess','score','export'].map(n=>'experiments/holdout-225/'+n+'.mjs'),
  ...['materials','study','score','repair'].map(n=>'experiments/agent-blind/'+n+'.mjs'),
  'experiments/evidence-next/packets.mjs','experiments/evidence-next/regrade.mjs'
];
if(ownership)scripts.push('tools/ownership.mjs','experiments/ownership/study.mjs',
  'experiments/ownership/protocol.md','experiments/ownership/locator.md');
if(joint)scripts.push('experiments/joint/study.mjs','experiments/joint/observe.mjs','experiments/joint/binding.mjs',
  'experiments/joint/protocol.md','experiments/joint/locator.md');
if(ablation)scripts.push(...['study.mjs','protocol.md','locator.md','record.mjs','score.mjs'].map(f=>'experiments/ablation/'+f));
if(refutation)scripts.push(...['study.mjs','protocol.md','locator.md','classify.mjs','score.mjs'].map(f=>'experiments/refutation/'+f));
const paths=['src','toolbox','experiments/oss-three','experiments/memlab-route',...scripts,
  'experiments/operation-identity/budget.json','package.json','pnpm-lock.yaml'];
if(ownership)paths.push('experiments/ownership/budget.json');
if(joint)paths.push('experiments/joint/budget.json');
if(ablation)paths.push('experiments/ablation/budget.json');
if(refutation)paths.push('experiments/refutation/budget.json');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true}).trim();
function objects(commit){
  assert.match(commit,/^[0-9a-f]{40}$/);
  const entries=git('ls-tree',commit,'--',...paths).split('\n').map(line=>{
    const [meta,name]=line.split('\t');
    return [name,meta.split(' ')[2]];
  });
  assert.deepEqual(entries.map(([name])=>name).sort(),paths.toSorted());
  return Object.fromEntries(entries);
}
function snapshot(){
  const {commit,digest:tool}=buildInfo();
  const budget=read(join(here,'budget.json'));
  const original=read(join(here,'../evidence-next/budget.json'));
  assert.deepEqual(budget,study==='ablation'?{...original,arms:['A','B','C','D','E']}:original);
  assert.equal(process.versions.node,budget.node);
  return {commit,tool,implementation:fingerprint(scripts),budget};
}
let verified;
export function frozenVersion(){
  if(verified)return verified;
  assert(existsSync(file),'Missing freeze record '+file);
  const version=read(file),current=snapshot();
  assert.equal(git('status','--porcelain','--',...paths),'','Frozen tools changed');
  assert.deepEqual(objects(version.commit),version.objects);
  assert.deepEqual(version,{...current,commit:version.commit,objects:objects(current.commit)});
  verified=version;
  return version;
}
export function candidate(){
  const version=snapshot();
  return {...version,dirty:!!git('status','--porcelain','--',...paths)};
}
export function checkCandidate(version,archive){
  const {tool,implementation,budget}=snapshot();
  assert.equal(version.tool,tool);
  assert.deepEqual(version.budget,budget);
  if(!archive)assert.equal(version.implementation,implementation,'Calibration candidate changed');
}
export function freeze(){
  assert.equal(git('status','--porcelain'),'','Commit all changes before freezing');
  const version=snapshot();
  if(ablation){
    const baseline=refutation?'f886b4b3a007aa3025fc5395f76cf90c445d482f':'759b5987445d082daf0da4bbffd41544965b9cd7';
    const core=['src','toolbox','tools/ownership.mjs','experiments/oss-three','experiments/memlab-route',
      'experiments/holdout-225/run.mjs','experiments/holder-v2/paths.mjs','experiments/operation-identity/observe.mjs',
      'experiments/joint','package.json','pnpm-lock.yaml'];
    assert.equal(git('diff','--name-only',baseline,version.commit,'--',...core),'','Tool must match '+baseline);
  }
  for(const id of ablation?[]:joint?['R1','R2']:ownership?['W0']:[]){
    const report=read(join(here,id.toLowerCase()+'-results.json'));
    const [calibration]=report.studies;
    assert.deepEqual(report.passed,[id]);
    assert(calibration.id===id&&calibration.gate&&!calibration.version.dirty);
    checkCandidate(calibration.version,false);
    if(joint)assert.deepEqual(objects(calibration.version.commit),objects(version.commit));
  }
  save(file,{...version,objects:objects(version.commit)});
  console.log('Frozen',frozenVersion().commit,version.tool,version.implementation);
}
if(process.argv[1]===import.meta.filename)freeze();
