import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';

const [outArg,engineArg='runs/eval-fresh',dataArg='runs']=process.argv.slice(2);
if(!outArg)throw Error('Usage: guards.mjs NEW_OUTPUT [ARCHIVED_ENGINES] [FRESH_DATA_PARENT]');
const out=resolve(outArg),eng=resolve(engineArg),data=resolve(dataArg),primary=join(data,'r7-primary'),other=join(data,'r7-repeat');
const read=async f=>JSON.parse(await readFile(f,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const result={defaults:[],invalid:[],registrationControls:[],controls:[]};
await mkdir(out);
async function cli(engine,series,dst,flags){
  const args=[join(eng,engine,'src/cli.mjs'),'candidates','--series',series,'--output',join(out,dst),...flags];
  const p=spawnSync(process.execPath,args,{encoding:'utf8',timeout:120000,windowsHide:true});
  assert.ok([0,2].includes(p.status),p.stderr||p.stdout);
  const envelope=JSON.parse(p.stdout);
  return {report:await read(envelope.resultPath),md:await readFile(envelope.markdownPath)};
}
for(const [id,folder] of [['J01',resolve('../memory-lab-registration-review/runs/isolated-action/review-primary')],['D01',resolve('../memory-lab-browser-retention-witness/runs/browser-witness')],...['D01','D03','L05','L06'].map(id=>[id,primary])]){
  const series=join(folder,id,'series.json'),key=(folder===primary?'new-':'historical-')+id;
  for(const [base,flags,mode] of [['r4',[],'default'],['r4',['--rank-retention'],'R4 ranking'],['r6',['--rank-retention','--dispatch-witness'],'R6 experiment']]){
    const tag=key+'-'+flags.length,a=await cli(base,series,tag+'-a',flags),b=await cli('r7',series,tag+'-b',flags);
    delete a.report.resources;delete b.report.resources;assert.deepEqual(b.report,a.report);assert.deepEqual(b.md,a.md);
    result.defaults.push({case:key,mode,mdSha256:sha(a.md),jsonWithoutResourcesSha256:sha(JSON.stringify(a.report))});
  }
}
const original=await read(join(primary,'D01','series.json')),o=await read(join(primary,'D01','oracle.json'));
for(const p of original.points)p.path=resolve(primary,'D01',p.path);
const swap=(await read(join(other,'D01','series.json'))).cleanupEvidence;
const unrelated=o.ledger['back-3'].find(v=>v.key===2);
const invalid=[
 ['missing','missing-cleanup-evidence',s=>{delete s.cleanupEvidence;}],
 ['other capture','cleanup-session-mismatch',s=>{s.cleanupEvidence=swap;}],
 ['other process','cleanup-session-mismatch',s=>{s.cleanupEvidence.session.browserPid++;}],
 ['old epoch','cleanup-session-mismatch',s=>{s.cleanupEvidence.epochId+='-old';}],
 ['wrong bytes','cleanup-checkpoint-mismatch',s=>{s.cleanupEvidence.frames[1].snapshotSha256=s.cleanupEvidence.frames[0].snapshotSha256;}],
 ['changed bracket','changing-cleanup-bracket',s=>{s.cleanupEvidence.frames[1].after.scopes[0].state='pending';}],
 ['late call','cleanup-call-outside-window',s=>{s.cleanupEvidence.calls[0].order=s.cleanupEvidence.frames[1].after.order;}],
 ['different returned promise','unbound-disposal-return',s=>{s.cleanupEvidence.calls[0].returnedPromiseId=unrelated.promiseId;}],
 ['method source changed','no-source-bound-enrollment',s=>{s.cleanupEvidence.calls[0].sourceSha256='0'.repeat(64);}],
 ['pending until followup','completion-not-observed-at-required-stage',s=>{for(const b of ['before','after'])s.cleanupEvidence.frames[1][b].scopes[0].state='pending';}],
 ['wrong scope with matching capture','no-source-bound-enrollment',s=>{
     s.cleanupEvidence.calls[0].scopeId=unrelated.scopeId;
     for(const f of s.cleanupEvidence.frames)for(const b of ['before','after'])f[b].scopes[0].scopeId=unrelated.scopeId;
 }],
 ['active sibling with copied completion and its actual identities','no-confirmed-co-owned-removal',s=>{
     const c=s.cleanupEvidence.calls[0];c.scopeId=unrelated.scopeId;c.priorPromiseId=c.returnedPromiseId=unrelated.promiseId;
     for(const f of s.cleanupEvidence.frames)for(const b of ['before','after'])Object.assign(f[b].scopes[0],{scopeId:unrelated.scopeId,promiseId:unrelated.promiseId});
 }],
];
for(const [i,[name,reason,change]] of invalid.entries()){
  const s=structuredClone(original);change(s);const file=join(out,'guard-'+i+'.json');await save(file,s);
  const r=(await cli('r7',file,'guard-result-'+i,['--rank-retention','--cleanup-opportunity'])).report.retentionRanking;
  assert.equal(r.cleanupWitness.matchedObjects,0,name);assert.equal(r.anomalyAssessment.status,'unknown');
  assert.ok(r.cleanupWitness.reason===reason || r.cleanupWitness.actions.some(a=>a.reason===reason),name+' '+JSON.stringify(r.cleanupWitness));
  result.invalid.push({name,reason,matched:0});
}
for(const set of ['r7-primary','r7-repeat']){
  const folder=join(data,set);
  const scores=await read(join(eng,set,'scores.json'));
  for(const [id,mode] of [['L04','same callback across namespaces after selective removal'],['L05','release and same-identity rebind'],['L06','two live registrations only one completed scope'],['L09','same record in a renewed generation']]){
    const row=scores.rows.find(r=>r.id===id),o=await read(join(folder,id,'oracle.json'));
    const pre=o.ledger['back-3'],follow=o.ledger['followup-5'],a=pre.find(v=>v.key===1),b=pre.find(v=>v.key===2);
    const endA=follow.find(v=>v.key===1),endB=follow.find(v=>v.key===2);
    const credited=row.r7.targets.flatMap(t=>t.matchedRegistrations.map(w=>w.recordId));
    if(id==='L04'||id==='L06'){
      assert.equal(a.handlerId,b.handlerId);assert.notEqual(a.recordId,b.recordId);assert.notEqual(a.namespace,b.namespace);
      assert.notEqual(a.scopeId,b.scopeId);assert.equal(endB.recordId,b.recordId);
    }
    if(id==='L04'){assert.equal(endA,undefined);assert.deepEqual(credited,[]);assert.deepEqual(o.response,[1]);}
    if(id==='L05'){assert.equal(endA.scopeId,a.scopeId);assert.equal(endA.promiseId,a.promiseId);assert.equal(endA.handlerId,a.handlerId);
      assert.equal(endA.namespace,a.namespace);assert.notEqual(endA.recordId,a.recordId);assert.deepEqual(credited,[]);assert.deepEqual(o.afterDrain,[0]);}
    if(id==='L06'){assert.equal(endA.recordId,a.recordId);assert.deepEqual(o.response,[2]);}
    if(id==='L09'){assert.equal(endA.recordId,a.recordId);assert.equal(endA.scopeId,a.scopeId);assert.notEqual(endA.promiseId,a.promiseId);assert.deepEqual(credited,[]);}
    const expected=id==='L06'?[a.recordId]:[];
    result.registrationControls.push({set,id,mode,before:[a,b],after:[endA??null,endB??null],credited,expected,exact:JSON.stringify(credited)===JSON.stringify(expected)});
  }
  for(const [id,expected] of [['D02',[0]],['D03',[1]],['D04',[1]],['L02',[0]],['L03',[1,1]],['L07',[1,0]],['L10',[0]]]){
    const o=await read(join(folder,id,'oracle.json'));assert.deepEqual(o.response,expected,id);
    if(id==='D04')assert.deepEqual(o.afterDrain,[0]);
    result.controls.push({set,id,response:o.response,afterDrain:o.afterDrain,presence:o.presence});
  }
}
for(const flags of [['--cleanup-opportunity'],['--rank-retention','--dispatch-witness','--cleanup-opportunity']]){
  const p=spawnSync(process.execPath,[join(eng,'r7/src/cli.mjs'),'candidates','--series',join(primary,'D01/series.json'),'--output',join(out,'bad-flags'),...flags],{encoding:'utf8',windowsHide:true});
  assert.ok(p.status!==0&&p.status!==null);assert.match(p.stderr+p.stdout,/--cleanup-opportunity requires/);
}
result.invalidFlagCombinations=2;await save(join(out,'guards.json'),result);
console.log(result.defaults.length,'compatibility pairs,',result.invalid.length,'invalid receipts,',result.registrationControls.length,'registration controls');
