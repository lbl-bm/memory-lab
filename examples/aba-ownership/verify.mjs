import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';

const out=resolve(process.argv[2]??'examples/aba-ownership'),root=resolve(process.argv[3]??'runs'),record=process.argv[4];
const pack=resolve('examples/aba-ownership'),json=async p=>JSON.parse(await readFile(p));
const reportBytes=await readFile(join(out,'results.json')),r=JSON.parse(reportBytes),planBytes=await readFile(join(pack,'plan.json'));
const git=(args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
const suite=r.suite,expected=['bounded edge slices give a direct-root target a turn behind a high-degree target',
  'WeakRef lineage does not retain released Subjects; a deliberately pinned Subject remains resolvable'];
assert.equal(suite.focused.fail,0);assert.equal(suite.full.tests,suite.full.pass+suite.full.fail);
assert.deepEqual(suite.full.failures,expected);assert.deepEqual(suite.previous.failures,expected);
assert.equal(r.rows.length,84);assert.equal(r.sample.newWindows,28);assert.equal(r.sample.historicalWindows,56);
assert.equal(r.sample.pairedWindows,18);assert.equal(r.sample.counterfactuals,4);assert.equal(r.adopted,false);
for(const [k,v] of Object.entries(r.checks))assert.equal(v,true,k);
assert.equal(r.adoptionGates.newPositiveBoth,false);assert.equal(r.adoptionGates.diagnosticNewBoth,true);
assert.equal(r.adoptionGates.noNewDiagnosticNormalFront,false);assert.equal(r.adoptionGates.lifetimeCollision,true);
function blob(b){return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
async function checkEngine(dir,rev) {
  const ls=git(['ls-tree','-rz',rev,'--','src','package.json']).split('\0').filter(Boolean),digest=createHash('sha256');let normalized=0;
  for(const line of ls){
    const [,id,path]=line.match(/^\d+ blob ([a-f0-9]+)\t(.+)$/s),b=await readFile(join(dir,path));
    digest.update(path+'\0'+b.length+'\0').update(b);
    if(blob(b)!==id){assert.equal(blob(Buffer.from(b.toString('utf8').replaceAll('\r\n','\n'))),id,path);normalized++;}
  }
  return {files:ls.length,normalized,actualBytesSha256:digest.digest('hex'),commit:rev};
}
const archive=resolve('../memory-lab-action-attribution/configs/r14-engines'),engines={};
for(const [k,path,rev] of [['r4',join(archive,'r4'),r.versions.r4],['r14',join(archive,'r14'),r.versions.r14Engine],
  ['r15',resolve('../memory-lab-observation-capability'),r.versions.r15Final],['r16',resolve('.'),r.versions.cliReport]])engines[k]=await checkEngine(path,rev);
function folder(c,rep,id){
  if(c==='new')return join(root,'r16-'+rep,id);
  if(c==='r3')return resolve('../memory-lab-retention-quality/runs',rep==='a'?'quality-v1':'quality-repeat',id);
  if(c==='development')return resolve('../memory-lab-paired-entry/runs/r12-'+rep,id,'usual');
  if(c==='r13')return resolve('../memory-lab-local-release/runs/r13-local/r13-'+rep,id,'usual');
  if(c==='r14')return resolve('../memory-lab-action-attribution/runs/r14-'+rep,id,'usual');
  if(c==='r15')return resolve('../memory-lab-observation-capability/runs/bounded-'+rep,id,'usual');
  throw Error(c);
}
const counts={newInputFiles:0,historicalInputFiles:0,newHeapFiles:0,checkedFreshReceipts:0,checkedSourceReports:0,
  methodRuns:0,rankedNewDiagnostic:0,identicalByteTwins:0};
const receipts=new Set(),epochs=new Set();
for(const rep of ['a','b']){
  const locked=await json(join(pack,'frozen-'+rep+'.json')),manifest=await readFile(join(root,'r16-'+rep,'freeze.json'));
  assert.equal(sha(manifest),locked.rawManifest);assert.equal(locked.rawManifest,r.manifests[rep].sha256);
  assert.equal(locked.planSha256,sha(planBytes));assert.equal(locked.rows.length,14);
  for(const c of locked.rows){
    assert.equal(c.status,'frozen');assert.equal(sha(await readFile(join(folder('new',rep,c.name),'receipt.json'))),c.receipt);
    assert.ok(!receipts.has(c.receipt)&&!epochs.has(c.epochId));receipts.add(c.receipt);epochs.add(c.epochId);counts.checkedFreshReceipts++;
    const row=r.rows.find(v=>v.rep===rep&&v.cohort==='new'&&v.id===c.name);assert.deepEqual(row.input.ordinaryFileDigests,c.files);
    assert.equal(row.collection.epochId,c.epochId);assert.equal(row.collection.build,c.build);
  }
  for(const group of ['new','old']){
    const key=group+'-'+rep,data=await readFile(join(root,(r.scorePrefix??'final')+'-'+key,'results.json'));
    assert.equal(sha(data),r.sourceReports[key]);counts.checkedSourceReports++;
  }
  assert.equal(sha(await readFile(join(root,'r3-fill-'+rep,'results.json'))),r.sourceReports['r3-fill-'+rep]);counts.checkedSourceReports++;
  const a=r.summary[rep].new;assert.equal(a.r4.scoredPositive,6);assert.equal(a.r4.selected,6);
  for(const k of [1,3,10]){assert.equal(a.r4.hits[k],0);assert.equal(a.strict.hits[k],0);assert.equal(a.diagnostic.hits[k],4);
    assert.equal(a.diagnostic.review[k].negative-a.r4.review[k].negative,2);assert.equal(a.diagnostic.review[k].mixed-a.r4.review[k].mixed,0);}
  assert.equal(a.diagnostic.mrr,2/3);assert.equal(a.diagnostic.expanded.nonTargetPaths,8);assert.equal(a.strict.expanded.requiredUnknown,14);
}
assert.equal(sha(await readFile(resolve('../memory-lab-observation-capability/examples/observation-capability/results.json'))),r.sourceReports.priorR15Report);
assert.ok(r.priorCapability.length===8&&r.priorCapability.every(x=>x.targets.some(t=>t.tie?.[1]===1)));
assert.equal(sha(await readFile(join(root,'r16-isolated-cost','results.json'))),r.sourceReports.dedicatedCost);
for(const row of r.rows){
  const dir=folder(row.cohort,row.rep,row.id),fresh=row.cohort==='new';
  for(const [path,h] of Object.entries(row.input.ordinaryFileDigests)){
    assert.equal(sha(await readFile(join(dir,path))),h,path);
    if(fresh){counts.newInputFiles++;if(path.endsWith('.heapsnapshot'))counts.newHeapFiles++;}else counts.historicalInputFiles++;
  }
  assert.equal(row.status,'produced');
  for(const [name,m] of Object.entries(row.methods)){
    assert.notEqual(m.status,'not-run');
    counts.methodRuns++;assert.equal(m.status,'produced');assert.equal(m.anomaly,'unknown');
    const actual=await json(resolve(m.localResult));
    assert.equal(sha(Buffer.from(JSON.stringify(actual.retentionRanking))),m.conservativeHash);
    const pos=m.targets.filter(t=>t.positive);assert.equal(pos.length,row.positive.filter(Boolean).length);
    for(const k of [1,3,10])assert.equal(pos.filter(t=>t.tie&&t.tie[1]<=k).length,m.metrics['hit'+k]);
    assert.equal(pos.reduce((n,t)=>n+(t.tie?1/t.tie[1]:0),0),m.metrics.rr);
    assert.ok(m.groups<=16&&m.objects<=64&&m.largestGroup<=8);
    if(m.work){
      const p=actual.abaOwnership;assert.deepEqual(p.witnesses,m.witnesses);assert.deepEqual(p.challenger,m.challenger);
      assert.deepEqual([...actual.retentionRanking.ranked.map(v=>v.nodeId),...p.challenger.added.map(v=>v.nodeId)],m.order);
      assert.ok(m.work.totalGraphWork<=200000);
    }
  }
  if(!fresh)continue;
  const {r4,strict,diagnostic}=row.methods,cap=row.collection,oracle=cap.oracle;
  assert.equal(strict.work.activeBytes,0);assert.equal(strict.work.directoryNodes,0);assert.ok(strict.work.headerBytes<=65536);
  assert.ok(strict.work.declaredActiveNodes+strict.work.declaredActiveEdges>200000);
  assert.equal(strict.reason,'cold-active-decoder-budget');assert.ok(strict.work.coldRecordCeiling<=200000);
  assert.deepEqual(strict.order,r4.order);assert.ok(diagnostic.work.coldRecordCeiling>200000);
  assert.equal(cap.cdp.listenerRows+cap.cdp.enumerationRows,0);
  assert.ok(!Object.keys(cap.cdp.byMethod).some(k=>k.startsWith('DOMDebugger.')||k.startsWith('Debugger.')));
  assert.equal(cap.cdp.byMethod['HeapProfiler.takeHeapSnapshot'].calls,row.id.endsWith('inspector-only')?7:6);
  assert.ok(oracle.before.every(Boolean));assert.ok(oracle.presence===undefined||oracle.presence.length===row.positive.length);
  if(row.id.endsWith('inspector-only'))assert.ok(oracle.presence[0]&&!oracle.audit.afterInspectorRelease[0]&&!diagnostic.challenger.added.length);
  if(row.id.endsWith('only-weak'))assert.ok(!oracle.presence[0]&&!oracle.audit.weakAfter&&!diagnostic.challenger.added.length);
  if(row.id.endsWith('released'))assert.ok(!oracle.presence.some(Boolean)&&!diagnostic.challenger.added.length);
  if(row.id.endsWith('active-sibling'))assert.ok(oracle.presence[2]&&oracle.post.every(v=>v.third)&&!diagnostic.order.includes(oracle.labels[2]));
  if(row.id.endsWith('parked-twin'))assert.ok(oracle.audit.actualResume&&diagnostic.order[0]===oracle.labels[0]);
  if(row.id.endsWith('no-return'))assert.ok(oracle.presence[0]&&!diagnostic.challenger.added.length);
  if(row.counterfactual){assert.equal(row.counterfactual.sameDigest,row.input.seriesSha256);assert.equal(row.counterfactual.sameAlgorithmOutput,true);counts.identicalByteTwins++;}
  for(const w of diagnostic.witnesses){
    counts.rankedNewDiagnostic++;assert.equal(w.after.length,4);assert.ok(w.after.every(x=>x.restored===w.baselineHome&&x.retained===w.target));
    assert.notEqual(w.temporary.owner,w.retained.owner);assert.equal(w.activeSha256,row.input.ordinaryFileDigests['active-1.heapsnapshot']);
    assert.ok(w.releasedPeers.length&&w.releasedPeers.every(p=>p.absentAtFollowup));
  }
  for(const m of ['r4','strict','diagnostic'])assert.equal(row.dedicatedCost.methods[m].conservativeSha256,row.methods[m].conservativeHash);
}
const result={checkedReportSha256:sha(reportBytes),caseTableSha256:sha(await readFile(join(out,'case-results.md'))),counts,engines,
  frozenManifests:r.manifests,adopted:r.adopted,suite:[suite.full.tests,suite.full.pass,suite.full.fail],sourceReports:r.sourceReports};
if(record)await save(record,result);
console.log(JSON.stringify(result,null,2));
