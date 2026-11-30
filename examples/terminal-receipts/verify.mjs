import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,engines} from './score.mjs';
const [dest='examples/terminal-receipts',rawArg='runs',record]=process.argv.slice(2),home=resolve('examples/terminal-receipts'),out=resolve(dest),raw=resolve(rawArg);
const bytes=await readFile(join(out,'results.json')),d=JSON.parse(bytes),lock=await json(join(home,'inputs.json'));
assert.equal(d.inputLockSha256,sha(await readFile(join(home,'inputs.json'))));assert.equal(lock.planSha256,sha(await readFile(join(home,'plan.json'))));
for(const [k,flag] of Object.entries(d.checks))assert.equal(flag,true,k);
const digest=(hash,b)=>createHash(hash).update(b).digest('hex'),git=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
async function checkTree(dir,ref){
  const ls=git(['ls-tree','-rz',ref,'--','src','package.json']).split('\0').filter(Boolean),archive=createHash('sha256');
  for(const line of ls){const [,id,file]=line.match(/^\d+ blob ([a-f0-9]+)\t(.+)$/s),b=await readFile(join(dir,file));
    const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');if(blob(b)!==id)assert.equal(blob(Buffer.from(b.toString('utf8').replaceAll('\r\n','\n'))),id,file);
    archive.update(file+'\0'+b.length+'\0').update(b);}
  return {commit:ref,files:ls.length,sha256:archive.digest('hex')};
}
const archive={};for(const m of ['r4','r14','r15','r16','r17'])archive[m]=await checkTree(engines[m],d.versions[m==='r17'?'cli':m]);
const counts={ordinaryFiles:0,ordinaryHeaps:0,supplementFiles:0,supplementHeaps:0,sourceFiles:0,physicalCliReports:0};
async function input(dir,files,late=false){for(const [n,h] of Object.entries(files)){
  assert.equal(sha(await readFile(join(dir,n))),h,n);counts[late?'supplementFiles':'ordinaryFiles']++;
  if(n.endsWith('.heapsnapshot'))counts[late?'supplementHeaps':'ordinaryHeaps']++;
}}
for(const [key,h] of Object.entries(d.sources)){assert.equal(sha(await readFile(join(raw,key))),h,key);counts.sourceFiles++;}
for(const [set,h] of Object.entries(lock.sets))assert.equal(sha(await readFile(join(raw,set,'freeze.json'))),h);
for(const w of lock.windows){
  const path=join(raw,w.set,w.name);await input(path,w.paths);
  const o=await json(join(path,'oracle.json'));
  if(w.flag==='on'){const r=await json(join(path,'terminal.json'));assert.ok(!o.labels.includes(r.receiver)&&!o.labels.includes(r.scope));
    assert.ok(!['label','target','candidate','leak','caseId'].some(k=>Object.hasOwn(r,k)));assert.equal(r.epoch,w.epoch);}
}
for(const l of d.late)await input(join(raw,'late-'+l.rep,l.id.split('-')[0]+'-omission'),l.files,true);
assert.equal(counts.ordinaryHeaps,400);assert.equal(counts.supplementHeaps,20);
assert.equal(sha(await readFile(join(engines.r16,'examples/aba-ownership/results.json'))),d.r16ReportSha256);assert.equal(d.adopted,false);
for(const rep of ['a','b']){
  const a=d.summary[rep].main,v=d.summary[rep].includingLaterExport;assert.equal(a.r4.windows,20);assert.equal(v.conditional.windows,22);
  for(const k of [1,3,10]){assert.equal(a.r4.hits[k],0);assert.equal(a.strict.hits[k],0);assert.equal(a.conditional.hits[k],4);assert.equal(a.conditional.positive,6);
    assert.equal(a.conditional.review[k].all,0);assert.equal(v.conditional.review[k].all,2);assert.equal(v.strict.review[k].all,0);}
  assert.equal(a.conditional.mrr,2/3);assert.equal(a.conditional.expansion.nonTargetEvidencePaths,10);assert.equal(v.conditional.expansion.nonTargetEvidencePaths,14);
  assert.equal(d.past[rep].windows,42);assert.equal(d.past[rep].equal,42);
}
async function checkCli(m){
  const value=await json(resolve(m.result??m.source));assert.equal(sha(Buffer.from(JSON.stringify(value.retentionRanking))),m.rankingHash);
  assert.equal(value.retentionRanking.anomalyAssessment.status,'unknown');
  const ids=value.groups.flatMap(g=>g.instances.map(i=>i.nodeId)).sort((a,b)=>a-b);
  if(m.selectionHash)assert.equal(sha(Buffer.from(JSON.stringify(ids))),m.selectionHash);
  if(m.proof){assert.deepEqual(value.terminalReceipts,m.proof);assert.ok(m.proof.work.totalGraphWork<=200000&&m.proof.work.charged<=12000);}
  counts.physicalCliReports++;
}
for(const r of [...d.rows,...d.late]){
  for(const m of Object.values(r.methods)){await checkCli(m);assert.equal(m.metrics.positive,r.positive.filter(Boolean).length);}
  for(const m of Object.values(r.cold??{}))await checkCli(m);
  if(r.id.endsWith('late-export'))assert.equal(r.oracle.audit.exportedAfterFollowup,true);
  if(r.id.endsWith('released'))assert.deepEqual(r.oracle.presence,[false]);
  if(r.id.endsWith('rebound'))assert.deepEqual(r.oracle.presence,[false,true]);
  if(r.id.endsWith('sibling'))assert.ok(r.oracle.presence.every(Boolean)&&r.oracle.post.every(p=>p.sibling));
  if(r.id.endsWith('second-owner')||r.id.endsWith('second-lease'))assert.ok(r.oracle.post.every(p=>p.legitimate));
  if(r.id.endsWith('queued'))assert.ok(r.oracle.audit.queuedConsumerUsed);
}
for(const h of d.history){assert.equal(h.now.rankingHash,h.oldRank);assert.equal(h.now.selectionHash,h.oldSelection);assert.equal(h.now.proof.reason,'terminal-receipt-missing');await checkCli(h.now);}
for(const a of d.ablations){const r=await json(resolve(a.file));if(a.kind==='duplicate-stage-path')assert.equal(r.retentionRanking.status,'unknown');
  else assert.equal(r.terminalReceipts.reason,a.reason??null);counts.physicalCliReports++;}
assert.ok(d.controls.twins.every(x=>x.same&&x.strictMetrics.review[1]===0));assert.ok(d.controls.paired.length===8);
assert.deepEqual(d.suite.full.failures,d.suite.previous.failures);assert.equal(d.suite.focused.tests,11);assert.equal(d.suite.full.tests,283);
const result={reportSha256:sha(bytes),tableSha256:sha(await readFile(join(out,'case-results.md'))),inputSha256:d.inputLockSha256,archive,counts,tests:[d.suite.full.tests,d.suite.full.pass,d.suite.full.fail],adopted:false};
if(record)await save(record,result);console.log(JSON.stringify(result,null,2));
