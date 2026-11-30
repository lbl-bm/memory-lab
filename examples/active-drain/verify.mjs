import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {json,hash} from './cli-score.mjs';
const [homeArg='examples/active-drain',rawArg='runs',receipt]=process.argv.slice(2),home=resolve(homeArg),raw=resolve(rawArg);
const report=await json(join(home,'results.json')),lock=await json('examples/active-drain/inputs.json');
assert.equal(report.inputs.manifestSHA256,sha(await readFile('examples/active-drain/inputs.json')));
let files=0,cli=0;const fingerprints=[];
for(const win of lock.rows){
 const dir=join(raw,win.rep,win.name),row=report.cases.find(x=>x.rep===win.rep&&x.case===win.name);
 for(const [name,digest] of Object.entries(win.files)){assert.equal(sha(await readFile(join(dir,name))),digest,name);files++;}
 assert.equal(row.inputs.pair,win.files['pair.json']);const a=row.outputs.active;
 for(const [name,m] of Object.entries(row.outputs)){
  const bytes=await readFile(m.cli),r=JSON.parse(bytes);assert.equal(sha(bytes),m.cliSha256);
  assert.equal(hash(r.retentionRanking),m.rankingHash);
  assert.equal(hash(r.groups.flatMap(g=>g.instances.map(v=>v.nodeId)).sort((x,y)=>x-y)),m.selectionHash);
  assert.ok(r.groups.length<=16&&r.selectedInstanceCount<=64&&r.groups.every(g=>g.instances.length<=8));assert.ok(m.work.totalGraphWork<=200000);
  assert.equal(r.retentionRanking.anomalyAssessment.status,'unknown');
  if(name==='active'){assert.equal(r.activeRelease.status,a.leadStatus);assert.equal(r.activeRelease.reason,a.reason);assert.deepEqual(r.activeRelease.review,m.review.records);
    assert.equal(r.pairedWorkflow.work.referenceHeaps,0);assert.equal(m.ordinaryHeapIO.heapReads,11);}
  fingerprints.push([win.rep,win.name,name,m.cliSha256]);cli++;
 }
 assert.equal(a.rankingHash,row.outputs.r4.rankingHash);assert.equal(a.selectionHash,row.outputs.r4.selectionHash);
 assert.equal(row.acquisition.usual.physicalHeaps,8);assert.equal(row.acquisition.reference.physicalHeaps,0);
}
const expected={physical:14,qualifiedByOracle:8,destinationAndSiblingCertified:8,priorLocalPathMarked:10,priorLocalMarkWithoutConsumptionOrStableSibling:6,
 originalPathAndDestinationAgree:4,matchingNormalExport:2,selectedQualifiedTargets:0,endToEndLeads:0,unknownPairs:18,sameRankingAndSelectionAsR4:18};
for(const rep of ['a','b']){const s=report.summary[rep];assert.deepEqual(s.stages,expected);assert.equal(s.methods.active.expanded,64);assert.equal(s.methods.active.required,38);
 assert.deepEqual(s.methods.active.object.anomaly.hits,[0,0,0]);assert.equal(s.methods.active.object.anomaly.n,4);assert.equal(s.methods.active.action.qualified.n,8);}
const git=(...args)=>execFileSync('git',args,{windowsHide:true,maxBuffer:16*1024*1024}),normalized=b=>sha(b.toString('utf8').replaceAll('\r\n','\n'));
const archives=[];for(const name of ['r4','r14']){
 const rev=report.engines[name],root=resolve('../memory-lab-action-attribution/configs/r14-engines',name),paths=git('ls-tree','-r','--name-only',rev,'--','src').toString().trim().split(/\r?\n/),ds=[];
 for(const p of paths){const digest=normalized(git('show',rev+':'+p));assert.equal(normalized(await readFile(join(root,p))),digest,p);ds.push([p,digest]);}
 archives.push({name,commit:rev,files:ds.length,digest:hash(ds)});
}
const history=report.history;assert.equal(history.r18.length,36);assert.ok(history.r18.every(x=>x.sameRanking&&x.sameSelection));
assert.equal(history.r14.length,14);assert.ok(history.r14.every(x=>x.exactR14&&x.exactR4&&x.activeFallback));
assert.ok(history.defaults.every(x=>x.sameSelection&&x.sameMarkdown&&x.ordinaryKeys));
for(const x of history.r14){for(const file of Object.values(x.cli))assert.ok((await json(file)).retentionRanking);}
assert.ok(report.guardChecks.length===10&&report.guardChecks.every(x=>x.status==='unknown'&&x.unhiddenRecords>0));
assert.ok(report.presentation.length===2&&report.presentation.every(x=>x.unchangedVerdict&&x.unchangedRanking));
assert.equal(report.tests.full.tests,289);assert.equal(report.tests.full.pass,287);
const correctness=report.correctnessOnly;
assert.deepEqual(git('diff','--name-only',report.engines.r4,correctness.commit).toString().trim().split(/\r?\n/).sort(),['src/candidate-paths.mjs','test/fair-path-scheduling.test.mjs']);
for(const path of ['src/candidate-paths.mjs','test/fair-path-scheduling.test.mjs'])assert.deepEqual(git('show',correctness.commit+':'+path),git('show',correctness.source+':'+path));
const verified={report:sha(await readFile(join(home,'results.json'))),cases:sha(await readFile(join(home,'case-results.md'))),frozenInputs:report.inputs.manifestSHA256,
 inputFiles:files,pairedCli:cli,cliDigest:hash(fingerprints),archives,historyWindows:36,historyPairs:14,singleArmTargets:history.r18.reduce((n,x)=>n+x.n,0),guards:10,renderedCli:2,
 ordinaryPhysicalHeaps:288,ordinaryPersistedHeaps:216,referenceHeaps:0,defaultChanged:false,rankingChanged:false,scopedReceiverGatePassed:false,correctnessCommit:correctness.commit};
if(receipt)await save(receipt,verified);else assert.deepEqual(await json(join(home,'verification.json')),verified);
console.log(JSON.stringify(verified,null,2));
