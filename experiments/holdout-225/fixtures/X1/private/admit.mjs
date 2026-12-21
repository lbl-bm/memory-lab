import assert from 'node:assert/strict';
import { join, relative } from 'node:path';
import { prepare, project, runSession } from '../../../../toolbox/run.mjs';
import { compare, verifySession } from '../../../../toolbox/review.mjs';
import { directory, digest, portable, read, save } from '../../../../toolbox/lib.mjs';
const budget=read(join(import.meta.dirname,'../../../../experiments/oss-three/budget.json'));
assert.equal(process.versions.node,budget.node);
const destination=directory(join(import.meta.dirname,'controls'),'pair-');
console.log(destination);
const results={}, receipts={};
for (const mode of ['old','fixed']) {
  const prepared=await prepare(project(join(import.meta.dirname,mode+'.json')),false);
  const {dir,report}=await runSession(prepared,'baseline',destination,budget.chrome);
  console.log(mode,report.status,report.stage,report.error,report.pageErrors,report.consoleErrors,report.facts);
  results[mode]=verifySession(dir);
  const file=join(dir,'session.json');
  receipts[mode]={file:portable(relative(import.meta.dirname,file)),sha256:digest(file)};
}
const comparison=compare(results.old,results.fixed);
save(join(destination,'comparison.json'),{comparison,receipts});
assert.deepEqual(comparison.reasons,[]);
console.log(comparison);
