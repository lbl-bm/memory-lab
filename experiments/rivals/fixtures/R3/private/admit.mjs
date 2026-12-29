import assert from 'node:assert/strict';
import {join} from 'node:path';
import {project,prepare,runSession} from '../../../../toolbox/run.mjs';
import {verifySession,compare} from '../../../../toolbox/review.mjs';
import {directory,read,digest,save} from '../../../../toolbox/lib.mjs';

const dir=directory(join(import.meta.dirname,'preflight'),'pair-');
const rows={},receipts={};
const budget=read(join(import.meta.dirname,'../../../../experiments/refutation/budget.json'));
console.log(dir);
for(const side of ['old','fixed']){
  const p=await prepare(project(join(import.meta.dirname,side+'.json')),false);
  const {dir:d,report:r}=await runSession(p,'baseline',dir,budget.chrome);
  console.log(side,r.status,r.stage,r.pageErrors,r.consoleErrors,r.error,r.facts?.map(f=>f.alive));
  rows[side]=verifySession(d);
  receipts[side]={sha256:digest(join(d,'session.json')),script:p.details.scriptHash,ms:r.elapsedMs};
}
const result=compare(rows.old,rows.fixed);
save(join(dir,'comparison.json'),{receipts,...result});
assert.deepEqual(result.reasons,[]);
assert.equal(result.before.retained,3);
assert.equal(result.after.retained,0);
console.log(result.status);
