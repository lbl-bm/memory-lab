// Grading only. Inputs and scoring keys never run in the UI or the probe.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash } from '../../src/config.mjs';
import { assessOwnership, projection } from '../../src/ownership-report.mjs';
import { verifyWrites } from '../../src/write-sites.mjs';
import { review } from '../callback-identity/review.mjs';
import { verifyTools, checkCodeMirror } from './packet.mjs';

const [root,vsRoot,grid,cache,output] = process.argv.slice(2);
const read = path => JSON.parse(readFileSync(path));
const load = path => read(new URL(path,import.meta.url));
const digest = path => hash(readFileSync(path));
const normalized = value => JSON.parse(JSON.stringify(value));
const fingerprint = value => hash(JSON.stringify(value));
const spec = load('cases.json');
const {current:prior,version} = load('../callback-identity/regressions.json');
const history = load('../callback-identity/transfer/result.json');
const {primary,second} = load('../callback-identity/transfer/key.json').groundTruth;
const controls = new Set(), profiles = new Set(), pages = new Set();
const median = times => [...times].sort((a,b)=>a-b)[1];

function auditProof(r,group,editor,poll) {
  const proof = group.instances.find(i=>i.label === editor.label);
  const row = r.journal.rows.find(x=>x.label === editor.label);
  const records = r.journal.timers.rows;
  const t = records.find(x=>x.ticket === proof.timer);
  assert.ok(row.alive && editor.ended && editor.closure.detached && editor.objectId === row.objectId);
  assert.equal(t.state,'active');
  assert.equal(t.site,group.holdingSite);
  assert.equal(t.op,poll?'setTimeout':'setInterval');
  assert.deepEqual(t.registered,t.final);
  assert.equal(t.final.objectId,editor.objectId);
  assert.equal(t.final.target,proof.identity);
  assert.equal(row.identity,proof.identity);
  assert.equal(t.final.generation,editor.phase);
  assert.equal(t.final.wrapper,proof.owner);
  assert.equal(t.final.member,proof.member);
  assert.deepEqual(t.final.path,proof.path);
  const fields = proof.path.filter(x=>x.key).map(x=>x.key);
  assert.deepEqual(fields,poll?['0','f','cm']:['input','cm']);
  const lastCapture = proof.path.filter(x=>x.capture).at(-1);
  assert.equal(lastCapture.capture,group.site);
  assert.equal(r.sources[group.site].captures[lastCapture.index],poll?'this':'display');
  const previous = poll && records.find(x=>x.ticket === t.parent);
  if (poll) {
    assert.equal(previous.state,'completed');
    assert.equal(previous.ticket,proof.previous);
    assert.equal(previous.fires,1);
    assert.ok(previous.firedAt<t.queuedAt && t.queuedAt<previous.endedAt);
    assert.deepEqual(previous.delivered,previous.registered);
    assert.equal(previous.delivered.target,proof.identity);
    assert.equal(previous.delivered.objectId,editor.objectId);
    assert.equal(previous.delivered.member,proof.member);
    assert.notEqual(previous.registered.path.at(-3).id,proof.path.at(-3).id);
  } else {
    assert.ok(t.fires>0 && t.parent===null);
    assert.deepEqual(t.delivered,t.registered);
  }
  // Remove exactly one link at a time. A separate intact path may still rank.
  const variants = [
    x=>{delete x.final;}, x=>{x.registered.member='other';},
    x=>{x.final.wrapper='other';}, x=>{x.final.target='other';},
    x=>{x.final.path.at(-2).id='other';}, (x,p,s)=>{delete s[group.site];},
    (x,p,s,f)=>{f.ended=false;},
    ...(poll?[(x,p)=>{delete p.delivered;}, (x,p)=>{p.state='active';},
      (x,p,s)=>{delete s[group.holdingSite];}]:[]),
  ];
  for (const change of variants) {
    const [j,s,f]=structuredClone([r.journal,r.sources,r.facts]);
    const find=ticket=>j.timers.rows.find(x=>x.ticket===ticket);
    change(find(t.ticket),find(t.parent),s,f.find(x=>x.label===editor.label));
    const {top}=assessOwnership(j,s,f);
    assert.ok(!top.some(g=>g.instances.some(i=>i.timer===t.ticket)),change.toString());
  }
  return {label:editor.label,target:proof.identity,wrapper:proof.owner,member:proof.member,ticket:t.ticket,
    ...(poll?{previous:t.parent,oldJob:previous.registered.path.at(-3).id,newJob:proof.path.at(-3).id}:{fires:t.fires}),
    rejected:variants.length};
}

function grade(r,old) {
  const {top} = r.prediction;
  const editors = r.facts.filter(f=>f.role==='retired' && f.subject==='editor');
  assert.equal(editors.length,3);
  assert.ok(top.length<=3 && top.every(g=>g.instances.every(i=>editors.some(e=>e.label===i.label))));
  if (!old) {
    assert.deepEqual(top,[]);
    return [];
  }
  const matches = (site,key) => site.file===key.file && site.line===key.line;
  return [primary,second].map((key,index)=>{
    const poll = index===1;
    const rank = top.findIndex(g=>matches(r.sources[g.site],key.registration) &&
      matches(r.sources[g.holdingSite],poll?{...key.storage,line:key.storage.endLine}:key.registration));
    assert.ok(rank>=0 && rank<3,key.registration.file+' missing in top three');
    const group = top[rank];
    assert.equal(group.instances.length,3);
    const proofs=editors.map(e=>auditProof(r,group,e,poll));
    for (const field of ['member','wrapper','target','ticket']) assert.equal(new Set(proofs.map(p=>p[field])).size,3);
    return {rank:rank+1,source:group.site,holder:group.holdingSite,proofs};
  });
}

function stats(counts) {
  const log={};
  for (const [phase,{timerRecords,timerGaps}] of Object.entries(counts)) {
    if (!timerRecords && !timerGaps) continue;
    const layer=log[phase]={};
    for (const [op,c] of Object.entries(timerRecords??{})) {
      assert.equal(c.received,c.kept+c.dropped);
      layer[op]=[c.received,c.kept,c.dropped];
    }
    for (const [reason,c] of Object.entries(timerGaps??{})) layer[reason]=c.dropped;
  }
  return log;
}

function editorArm(side) {
  const dir=resolve(root,'cm-'+side), app=resolve(cache,side);
  const file=name=>join(dir,'evidence',name);
  const get=name=>read(file(name+'.json'));
  const old=side==='old', prior=history[side];
  verifyTools(dir);
  execFileSync(process.execPath,['run.mjs','verify'],{cwd:dir,env:{...process.env,APP_ROOT:app},windowsHide:true});
  const plan=get('plan'), start=get('started'), verification=get('verification');
  assert.ok(verification.valid && verification.profileCount===6);
  assert.equal(plan.scriptDigest,history.script);
  assert.equal(start.planDigest,digest(file('plan.json')));
  assert.ok(plan.frozenAt<start.startedAt);
  assert.deepEqual(plan.settings.limits,{declarations:64,resources:512,events:2048,identitiesUpperBound:4096});
  const built=get('on-build'), bundle=readFileSync(file('on.js'),'utf8');
  const sessions=plan.settings.order.map((name,i)=>{
    const r=get(name), on=name.startsWith('on-');
    assert.equal(r.name,name);
    assert.equal(r.on,on);
    assert.equal(r.status,'completed');
    assert.equal(r.browser.version,version.chrome);
    assert.equal(r.node,'v'+version.node);
    assert.ok(r.isolation.profileRemoved && r.isolation.chromiumSandbox && !r.isolation.noSandboxFlag);
    profiles.add(r.isolation.profile);
    pages.add(r.business[0].state.pageId);
    const mode=on?'on':'off';
    assert.deepEqual(r.hashes,get(mode+'-build').hashes);
    for (const path of ['host','app',...(on?['probe']:[])])
      assert.equal(r.hashes['/'+path+'.js'],digest(file((path==='app'?mode:path)+'.js')));
    const states=r.business.map(({name,state:{pageId,probe,...state}})=>[name,state]);
    controls.add(fingerprint([r.hashes['/host.js'],states]));
    const facts=r.facts.map(({objectId,...fact})=>fact);
    assert.equal(fingerprint(facts),prior.sessions[i].facts,'liveness changed from 4d87711');
    assert.equal(facts.filter(f=>f.role==='companion' && f.alive).length,2);
    const live=facts.filter(f=>f.role==='retired' && f.alive);
    for (const subject of ['editor','document'])
      assert.equal(live.filter(f=>f.subject===subject).length,old?3:0);
    const session={name,ms:r.elapsedMs};
    if (!on) return session;
    assert.equal(r.journal.at,'followup');
    const sources=verifyWrites(r.journal,built.sites,bundle,f=>readFileSync(join(app,f),'utf8'));
    assert.deepEqual(sources,r.sources);
    assert.deepEqual(projection(r.counts,r.report,r.journal),r.projection);
    assert.deepEqual(normalized(assessOwnership(r.journal,sources,r.facts)),r.prediction);
    return {...session,used:r.projection.used,drops:r.report.coverage.dropped,timers:stats(r.counts),
      paths:grade(r,old),prediction:fingerprint(r.prediction)};
  });
  const off=sessions.slice(0,3).map(t=>t.ms), on=sessions.slice(3).map(t=>t.ms);
  const msOff=median(off), msOn=median(on);
  const msTotal=Number(readFileSync(join(dir,'batch-ms.txt'),'ascii'));
  const prepMs=msTotal-sessions.reduce((sum,r)=>sum+r.ms,0);
  assert.ok(prepMs>=0);
  return {sha:prior.sha,tree:prior.tree,manifest:digest(join(dir,'SHA256SUMS')),plan:start.planDigest,
    frozenAt:plan.frozenAt,started:start.startedAt,checkedAt:verification.checkedAt,
    facts:prior.sessions[0].facts,remaining:old?3:0,documents:old?3:0,checks:13,live:2,
    off,on,observed:sessions.slice(3),prepMs,
    measures:{msOff,msOn,deltaMs:msOn-msOff,deltaPct:Number(((msOn/msOff-1)*100).toFixed(2)),
      changeOnMs:msOn-prior.on,changeDeltaMs:msOn-msOff-prior.deltaMs}};
}

checkCodeMirror(cache);
assert.equal(history.hits,0);
const result=review(root,false,grid,vsRoot);
const initial = read(join(root,'run.json'));
if (initial.vs02Exit) {
  const partial = read(initial.vs02).cases[0];
  assert.ok(partial.trials.every(t=>!t.probe));
  result.inputs.interrupted={vs02:initial.vs02,sha256:digest(initial.vs02),
    off:partial.trials.length,on:0,excluded:true,error:partial.reason.split(',')[0]};
}
assert.equal(result.revision,spec.probe);
assert.equal(result.host,prior.host);
for (const id of ['VS02','H01']) for (const side of ['before','fixed']) {
  const baseline=prior.sessions[id][side], now=result.sessions[id][side];
  for (const field of ['control','actions','facts','remaining']) assert.equal(baseline[field],now[field],id+' '+field);
  const m=result.measures[id][side], prev=prior.measures[id][side];
  m.changeOnMs=m.msOn-prev.msOn;
  m.changeDeltaMs=m.deltaMs-prev.deltaMs;
  assert.ok(now.observed.every(o=>side==='before'?o.rank>=1 && o.rank<=3:!o.candidates));
}
const vs=read(result.inputs.vs02).cases[0].trials.filter(t=>t.probe);
for (const side of ['before','fixed']) for (const [i,t] of vs.filter(t=>t.side===side).entries()) {
  result.sessions.VS02[side].observed[i].timers=stats(t.counts);
  const gridSession=read(join(root,side,'on-'+(i+1)+'.json'));
  result.sessions.H01[side].observed[i].timers=stats(gridSession.measurement.counts);
}
const before=editorArm('old'), fixed=editorArm('fixed');
assert.ok(result.finished<before.frozenAt && before.checkedAt<fixed.frozenAt);
assert.deepEqual([controls.size,pages.size,profiles.size],[1,12,12]);
result.finished=fixed.checkedAt;
result.sessions.H02={};
result.measures.H02={};
result.prepMs.H02={};
for (const [side,{measures,prepMs,...session}] of Object.entries({before,fixed})) {
  result.sessions.H02[side]=session;
  result.measures.H02[side]=measures;
  result.prepMs.H02[side]={outsideSessions:prepMs};
}
const hits=Object.fromEntries(spec.cases.map(({id})=>{
  const count=result.sessions[id].before.observed.filter(o=>id==='H02'?
    o.paths.length===2 && o.paths.every(p=>p.proofs.length===3):o.rank<=3 && o.proofs.length===3).length;
  assert.equal(count,3,id);
  return [id,count];
}));
const report=normalized({status:'verified',type:'known-regression',version,baseline:spec.baseline,
  originalHoldout:{H01:'0/3',H02:'0/3'},timerCounts:['received','kept','dropped'],
  nativeDrops:'Separate from timer counters',hits,...result});
if (output) writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
else assert.deepEqual(report,load('results.json'));
console.log(JSON.stringify({status:report.status,hits:report.hits,measures:report.measures,inputs:report.inputs},null,2));
