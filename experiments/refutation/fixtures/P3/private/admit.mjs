import assert from 'node:assert/strict';
import {join} from 'node:path';
import {project,prepare,runSession,policy} from '../../../../toolbox/run.mjs';
import {verifySession,compare} from '../../../../toolbox/review.mjs';
import {directory,read,digest,save} from '../../../../toolbox/lib.mjs';

const base=import.meta.dirname;
const dir=directory(join(base,'preflight'),'pair-');
const rows={},preflight={};
const budget=read(join(base,'../../../../experiments/refutation/budget.json'));
assert.equal(budget.mode,policy.mode);
console.log(dir);
for(const side of ['old','fixed']){
  const p=await prepare(project(join(base,side+'.json')),false);
  const {dir:d,report:r}=await runSession(p,'baseline',dir,budget.chrome);
  console.log(side,r.status,r.stage,r.pageErrors,r.consoleErrors,r.error,r.facts?.map(f=>f.alive));
  rows[side]=verifySession(d);
  preflight[side]={sha256:digest(join(d,'session.json')),script:p.details.scriptHash,ms:r.elapsedMs};
}
const result=compare(rows.fixed,rows.old);
save(join(dir,'comparison.json'),{preflight,...result});
assert.deepEqual(result.reasons,[]);
assert.equal(result.before.retained,3);
assert.equal(result.after.retained,0);
console.log(result.status,JSON.stringify(preflight));
