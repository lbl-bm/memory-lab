import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {engines,json,grade,asHash} from './score.mjs';

const [published='examples/batch-retention',rootArg='runs',receipt]=process.argv.slice(2),root=resolve(rootArg);
const plan='examples/batch-retention/plan.json',lockPath='examples/batch-retention/inputs.json',lock=await json(lockPath),
  reportFile=join(published,'results.json'),tableFile=join(published,'case-results.md'),report=await json(reportFile);
const g=(...args)=>execFileSync('git',args,{maxBuffer:32*1024*1024});
const fileHash=async p=>{const h=createHash('sha256');for await(const x of createReadStream(p))h.update(x);return h.digest('hex');};
assert.equal(sha(await readFile(plan)),lock.planSha);
assert.equal(asHash(JSON.parse(g('show','0fef2b0:'+plan))),asHash(await json(plan)));
assert.equal(sha(await readFile(lockPath)),report.manifestSha);
assert.ok(Object.values(report.check).every(Boolean));assert.equal(report.adopted,false);
assert.equal(lock.rows.length,36);let files=0,heaps=0;
for(const w of lock.rows){
  const d=join(root,w.rep,w.id);for(const [file,digest] of Object.entries(w.files)){
    assert.equal(await fileHash(join(d,file)),digest,w.rep+'/'+w.id+'/'+file);files++;if(file.endsWith('.heapsnapshot'))heaps++;
  }
}
const shaSource=s=>sha(Buffer.from(s.toString('utf8').replaceAll('\r\n','\n')));
const archives=[];
for(const [dir,rev] of [[engines.r4,report.baselines.r4],[engines.r17,report.baselines.r17],[engines.conservative,report.rankingFreeze]]){
  const paths=g('ls-tree','-r','--name-only',rev,'--','src').toString().trim().split(/\r?\n/),digests=[];
  for(const p of paths){const a=shaSource(g('show',rev+':'+p)),b=shaSource(await readFile(join(dir,p)));assert.equal(a,b,p);digests.push([p,a]);}
  archives.push({rev,files:paths.length,digest:asHash(digests)});
}
for(const path of report.correctnessOnly.files)assert.deepEqual(g('show',report.correctnessOnly.commit+':'+path),g('show',report.correctnessOnly.source+':'+path));
assert.deepEqual(g('diff','--name-only',report.baselines.r4,report.correctnessOnly.commit).toString().trim().split(/\r?\n/).sort(),report.correctnessOnly.files.toSorted());
let physical=0;const fingerprints=[];
async function checkResult(result,targets,locked){
  const raw=await json(resolve(result));physical++;const got=grade(raw,targets);
  if(locked){assert.deepEqual(got.metrics,locked.metrics);assert.equal(got.rankingHash,locked.rankingHash);assert.equal(got.selectionHash,locked.selectionHash);}
  fingerprints.push([result,got.rankingHash,got.selectionHash,got.work?.charged??0]);
  return got;
}
for(const row of report.caseRows)for(const methods of Object.values(row.methods))for(const method of Object.values(methods)){
  assert.equal(method.status,'produced');await checkResult(method.result,row.externalTargetIds,method);
}
for(const row of report.history){const got=await checkResult(row.result,[]);assert.equal(got.rankingHash,row.oldRank);assert.equal(got.selectionHash,row.oldSelection);}
for(const c of report.controls){
  if(c.result){const v=await checkResult(c.result,[]);if(c.kind==='ablation')assert.equal(v.reason,c.reason);}
  else{for(const name of [c.original,c.next]){assert.ok((await json(resolve(name))).groups);physical++;}}
}
for(const record of report.io)for(const sample of Object.values(record.methods))await checkResult(sample.result,[]);
const proof={reportSha256:await fileHash(reportFile),tableSha256:await fileHash(tableFile),frozenInputSha256:report.manifestSha,
  planPhysicalSha256:lock.planSha,checkedFiles:files,physicalPrimaryAndExtraHeaps:heaps,checkedCliRuns:physical,
  cliDigests:asHash(fingerprints),archives,adopted:report.adopted,tests:report.tests.map(t=>[t.which,t.tests,t.pass,t.fail]),
  heldout:'MutationObserver plus both future-consumption twins frozen before acquisition'};
if(receipt)await save(receipt,proof);
else assert.deepEqual(await json(join(published,'verification.json')),proof);
console.log(JSON.stringify(proof,null,2));
