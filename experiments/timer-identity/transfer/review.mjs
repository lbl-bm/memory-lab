// Verify only the original attempt. Never launch a browser or manufacture a candidate.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { hash } from '../../../src/config.mjs';
import { verifyWrites, markWrites } from '../../../src/write-sites.mjs';
import { assessOwnership, projection } from '../../../src/ownership-report.mjs';
import { material } from './material.mjs';
import '../check-seal.mjs';

const home=import.meta.dirname;
const cache=resolve(process.argv[2] ?? 'runs/setter-1fa4e3c7a3bd410ab3052aa02f30c463');
const read=path=>JSON.parse(readFileSync(path));
const load=name=>read(join(home,name));
const digest=path=>hash(readFileSync(path));
const fingerprint=value=>hash(JSON.stringify(value));
const canonical=value=>JSON.parse(JSON.stringify(value));
const median=times=>[...times].sort((a,b)=>a-b)[1];
const freeze=load('../freeze.json'), selection=load('selection.json'), action=load('action.json');
const key=load('key.json'), tools=load('tools.json');
const runtime=load('../../callback-identity/runtime.json');
const phases=['setup','warmup','return-1','return-2','return-3'];
const order=['off-1','off-2','off-3','on-1','on-2','on-3'];
const lock={'run.mjs':action.scriptSha256,'tools.json':selection.toolsSha256,
  'reproduce.md':selection.neutralSha256,'PROCEDURE.md':selection.procedureSha256};
for (const [name,pin] of Object.entries({...lock,'key.json':selection.keySha256})) {
  const path=name==='PROCEDURE.md'?'../../callback-identity/transfer/'+name:name;
  assert.equal(digest(join(home,path)),pin,path);
}
assert.equal(digest(join(cache,'private/key.json')),selection.keySha256);
assert.equal(key.selectedAt,selection.selected);
assert.ok(key.locked && key.selectedCount===1 && freeze.sealedUTC<selection.selected &&
  selection.selected<selection.sealed && selection.sealed<action.frozenAt);
assert.deepEqual(Object.keys(tools),freeze.tools);
for (const file of freeze.tools) assert.equal(tools[file],freeze.files[file]);

const profiles=new Set(), pages=new Set(), controls=new Set(), policies=new Set(), observers=new Set();
function sessionFacts(r) {
  assert.equal(r.node,'v'+runtime.node);
  assert.equal(r.browser.version,runtime.chrome);
  assert.ok(r.status==='completed' && r.elapsedMs<=120000);
  assert.deepEqual([r.errors,r.pageErrors,r.consoleErrors,r.isolation.blocked],[[],[],[],[]]);
  const iso=r.isolation;
  assert.ok(iso.headless && iso.chromiumSandbox && iso.temporaryProfile && iso.temporaryProfileRemoved &&
    !iso.noSandboxFlag && iso.extensionsDisabled && iso.serviceWorkers==='block');
  assert.match(iso.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  profiles.add(iso.profile);
  pages.add(r.pageEpoch);
  assert.deepEqual(r.samples.map(x=>x.cycle),[0,1,2,3,3]);
  assert.ok(r.samples.every(x=>x.forcedGC) && r.mainWorlds.length===1 && r.navigations.length===1);
  assert.ok(r.samples.at(-1).timestamp<=r.terminalTime && r.terminalTime<=r.reopen.steps[0].time);
  assert.equal(r.business.length,25);
  assert.ok(r.reopen.restored && r.reopen.excluded && r.reopen.steps.length===4);
  const steps=[...r.business,...r.reopen.steps].map(({step,action,state:s})=>{
    assert.ok(s.epoch===r.pageEpoch && s.noteMounted && s.note.editable && s.note.tagsVisible);
    return [step,action,s.note.tags,s.draft?.tags,s.draftMounted,s.current];
  });
  controls.add(fingerprint([r.digests['host.js'],steps]));
  assert.equal(r.facts.length,5);
  assert.equal(new Set(r.facts.map(f=>f.objectId)).size,5);
  for (const [n,f] of r.facts.entries()) {
    const c=r.closure[n];
    assert.equal(f.label,n?'draft-'+n:'note-0');
    assert.equal(f.role,n>1?'retired':n?'warmup':'companion');
    assert.ok(f.phase===phases[n] && f.generation===n && c.label===f.label && f.objectId===c.objectId);
    assert.ok(c.freshInput && c.freshEditor && c.mounted && f.ended===!!n);
    assert.equal(f.identity,f.alive?true:null);
    if (!n) assert.ok(f.alive && f.sameCompanion && !c.destroyCalls);
    else {
      assert.ok(c.sameInputAtClose && c.sameEditorAtClose && c.destroyReturned && c.wrapperDetached &&
        c.inputDetached && c.sectionDetached && c.hostReleased && c.ended && c.destroyCalls===1);
      assert.deepEqual(c.tagsAtClose,['review','draft']);
    }
  }
  return r.facts.map(({objectId,...fact})=>fact);
}

function verifyProbe(dir,r,source) {
  const load=name=>read(join(dir,r.name,name+'.json'));
  const on=join(dir,'bundle-on'), sites=read(join(on,'sites.json')), bundle=readFileSync(join(on,'app.js'),'utf8');
  const {journal,counts,report,facts}=load('terminal');
  const sources=verifyWrites(journal,sites,bundle,source);
  assert.deepEqual(sources,load('sources'));
  const budget=projection(counts,report,journal);
  assert.deepEqual(budget,load('projection'));
  const ranking=load('ranking');
  assert.deepEqual(canonical(assessOwnership(journal,sources,facts)),ranking);
  assert.deepEqual(ranking.top,load('top'));
  assert.deepEqual(ranking.top,[],'A nonempty prediction needs separate review against the sealed key');
  assert.equal(journal.errors,0);
  assert.equal(journal.at,'followup');
  assert.equal(new Set(journal.rows.map(row=>row.identity)).size,5);
  const retired=ranking.outcomes.filter(o=>facts.find(f=>f.label===o.label)?.role==='retired');
  assert.ok(retired.length===3 && retired.every(o=>o.status==='insufficient-evidence' && o.targetEnd));
  assert.ok(journal.rows.every(x=>!x.links.length));
  // Separate the static registry from the actual runtime sources and ranking.
  const intervals=sites.filter(s=>s.op==='setInterval');
  assert.equal(intervals.length,1);
  const [site]=intervals;
  assert.deepEqual(site,markWrites(source(site.file),site.file).sites.find(s=>s.id===site.id));
  assert.ok(bundle.includes(site.id) && !sources[site.id]);
  assert.equal(journal.timers.rows.filter(t=>t.op==='setInterval').length,0);
  let unreadable=0;
  for (const phase of phases) {
    const c=counts[phase];
    assert.deepEqual(c.resources.setInterval,{received:1,kept:1,dropped:0});
    assert.deepEqual(c.timerRecords.setInterval,{received:1,kept:0,dropped:1});
    assert.deepEqual(Object.keys(c.timerGaps),['unreadable-callback']);
    const lost=Object.values(c.timerRecords).reduce((n,v)=>n+v.dropped,0);
    assert.equal(lost,c.timerGaps['unreadable-callback'].dropped);
    unreadable+=lost;
  }
  assert.equal(report.coverage.dropped,0);
  return {top:ranking.top,prediction:digest(join(dir,r.name,'ranking.json')),insufficient:retired.length,
    used:budget.used,nativeDrops:report.coverage.dropped,intervalsNative:phases.length,intervalsLinked:0,
    unreadable,verifiedSites:Object.values(sources).map(s=>[s.file,s.line,s.op])};
}

function arm(side,folder,experiment,expectedSeal) {
  const root=join(cache,folder), app=join(cache,side), dir=join(root,experiment);
  const tree=material(cache,side,app);
  for (const [name,pin] of Object.entries({...lock,...tools})) assert.equal(digest(join(root,name)),pin,name);
  assert.equal(digest(join(dir,'SHA256SUMS')),expectedSeal);
  execFileSync(process.execPath,['run.mjs','verify'],{cwd:root,env:{...process.env,APP_ROOT:app},windowsHide:true});
  const freeze=read(join(dir,'frozen/seal.json'));
  const plan=read(join(dir,'frozen/plan.json'));
  const records=join(dir,'record'), log=read(join(records,'experiment.json'));
  assert.deepEqual(log.freeze,freeze);
  assert.equal(freeze.scriptSha256,action.scriptSha256);
  assert.ok(freeze.frozenAt<log.start && log.start<log.end);
  if (side==='old') {
    assert.deepEqual(freeze,action);
    assert.equal(tree.tree,selection.oldTree);
    const {path,line,statement}=key.groundTruth.original.write;
    assert.equal(readFileSync(join(app,path),'utf8').split(/\r?\n/)[line-1].trim(),statement);
  }
  const {source,...common}=plan.inputs;
  policies.add(fingerprint({...plan,inputs:common}));
  assert.deepEqual(plan.order,order);
  assert.deepEqual(plan.limits,{actionMs:10000,sessionMs:120000,settleMs:250,followupDelayMs:1000});
  const sessions=order.map(name=>{
    const r=read(join(records,name,'receipt.json'));
    const on=name.startsWith('on-');
    assert.equal(r.name,name);
    assert.deepEqual(r.inputs,plan.inputs);
    assert.deepEqual(r.limits,plan.limits);
    assert.deepEqual(r.freeze,freeze);
    assert.equal(r.arm,on?'on':'off');
    assert.deepEqual(r.digests,read(join(records,'bundle-'+r.arm,'served.json')));
    const facts=sessionFacts(r);
    const row={name,ms:r.elapsedMs,facts:fingerprint(facts),warmup:facts[1].alive,
      remaining:facts.filter(f=>f.role==='retired' && f.alive).length};
    if (on) {
      observers.add(r.digests['observer.js']);
      row.probe=verifyProbe(records,r,f=>readFileSync(join(app,f),'utf8'));
    }
    return row;
  });
  assert.equal(new Set(sessions.map(s=>s.facts)).size,1);
  const off=median(sessions.slice(0,3).map(s=>s.ms)),on=median(sessions.slice(3).map(s=>s.ms));
  return {...tree,folder,experiment,manifest:expectedSeal,frozenAt:freeze.frozenAt,plan:freeze.planSha256,
    started:log.start,finished:log.end,sessions,off,on,deltaMs:on-off};
}

const old=arm('old','before',action.experiment,'1c7dc5d9d334af4420a84469640891e38fcfb0293ffaf336983394e834208522');
const fixed=arm('fixed','after','run-005b07f169a02281','52be1f319ea4dcf913fa87997019b3e293c01eff594e02f2bbcd0ca3c2c8d1a5');
assert.ok(old.finished<fixed.frozenAt);
assert.deepEqual([profiles.size,pages.size,policies.size,controls.size,observers.size],[12,12,1,1,1]);
const reproduced=old.sessions.every(t=>t.remaining===3);
const released=fixed.sessions.every(t=>t.remaining===0);
const eligible=reproduced && released;
const result={id:selection.case,probe:freeze.probe,freeze:selection.freeze,cache:basename(cache),runtime,
  script:action.scriptSha256,profiles:profiles.size,controls:true,parity:true,checksPerSession:25,reopenChecks:4,
  reproduced,released,required:2,hits:eligible?0:null,status:eligible?'miss':'untested',
  controlBlame:0,scoring:'Empty sealed lists. Static registry entries give no credit.',old,fixed};
if (process.argv[3]) writeFileSync(process.argv[3],JSON.stringify(result,null,2)+'\n',{flag:'wx'});
else assert.deepEqual(result,load('result.json'));
console.log(JSON.stringify({id:result.id,status:result.status,hits:result.hits,required:result.required,
  reproduced,released,profiles:profiles.size,deltasMs:[old.deltaMs,fixed.deltaMs]}));
