// B24 is evaluation-only. The application, declared target and independent
// judgment are never inputs to discovery except for the public app & actions.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join,relative,dirname} from 'node:path';
import {buildInfo,directory,digest,inside,portable,read,root,save} from '../../toolbox/lib.mjs';
import {execute} from '../../toolbox/cli.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {discoverExits} from '../../toolbox/discovery.mjs';
import {replay} from '../exit-discovery/review.mjs';
import {graphOf} from '../exit-discovery/graph.mjs';
import {reviewTicket} from '../conditional/review.mjs';
import {createRepairJournal} from '../../toolbox/natural/client.mjs';
import {verifyRecords} from './records.mjs';

const phase=process.argv[2];
assert(['discovery','responsibility','natural'].includes(phase));
const local=f=>portable(relative(root,f));
const home=join(root,'runs/active-check-ab/B24'),u=join(root,'runs/conditional/U32');
const plan=join(root,'runs/b24-coverage/test-pHrff8/plan.json');
const archive=join(root,'runs/exit-discovery/evaluation-osM5jw/run.json');
assert.equal(digest(plan),'f0dd8b2b488a589a95829bec5c65fe7d5a02c49acc1f24ffb37b554c9149fd10');
assert.equal(digest(archive),'1db8a43572d88269e0b28006505052a27e02164c2cd6d1e13aa2e3af93a7e021');
const {versions,study}=read(plan);
assert.equal(study,digest(join(root,'experiments/active-check-ab/screen-24.json')));
const tool=buildInfo(true),script=digest(import.meta.filename);
const out=directory(join(root,'runs/exit-regression'),phase+'-');
const journal=phase==='natural'?createRepairJournal({directory:join(out,'journal'),source:'replay'}):null;
console.log('Output',local(out),tool.digest);
save(join(out,'plan.json'),{phase,tool,script,plan:digest(plan),study,archive:digest(archive),
  order:['attempt-1','attempt-2','attempt-3','fixed','PrimeReact replay','PrimeReact original + fixed','controls']});
const runs=[],profiles=new Set(),isolates=new Set();
function current(){
  assert.equal(buildInfo(true).digest,tool.digest);
  assert.equal(digest(import.meta.filename),script);
}
async function capture(name,publicRoot,app,expected){
  current();
  const cfg=read(join(publicRoot,'project.json')),folder=join(out,name);
  mkdirSync(folder);
  const config=join(folder,'project.json');
  save(config,{...cfg,scenario:join(publicRoot,cfg.scenario),entry:join(app,'demo.js'),root:app});
  const receipt=await execute(['inspect','--config',config,'--output',folder],undefined,
    journal?{role:'after',journal}:undefined);
  save(join(folder,'receipt.json'),receipt);
  assert.equal(receipt.status,'completed',receipt.error);
  if(phase!=='discovery'){
    const ticket=reviewTicket(receipt.directory,{},app);
    save(join(folder,'ticket.json'),{check:ticket.check,guide:ticket.guide});
    // The pre-trial gate can offer an escalation, while an after-heap
    // receipt has already paid for a capture. Both must offer the same hints.
    assert.deepEqual(ticket.check.signals,receipt.repairCoverage.signals);
    assert.deepEqual(ticket.check.hints,receipt.repairCoverage.hints);
    assert.deepEqual(ticket.check.unexplained,receipt.repairCoverage.unexplained);
    assert.equal(ticket.check.message,receipt.repairCoverage.message);
  }
  const r=verifySession(receipt.directory);
  assert.equal(r.tool.digest,tool.digest);
  assert.equal(r.project.scriptHash,expected.script);
  if(expected.input)assert.equal(r.project.inputHash,expected.input);
  assert.equal(r.project.scenarioHash,digest(join(publicRoot,cfg.scenario)));
  assert(!profiles.has(r.profile)&&!isolates.has(r.isolate));
  profiles.add(r.profile);isolates.add(r.isolate);
  assert(!r.facts.length&&!r.related?.length&&r.peer==='checked'&&r.reopen==='checked');
  assert.equal(receipt.exitDiscovery.frameCount,13);
  assert(!r.discovery.limited&&!r.discovery.untracked);
  const row={name,receipt:local(join(folder,'receipt.json')),sha:digest(join(folder,'receipt.json')),
    session:local(receipt.directory),sessionHash:receipt.sessionSha256,chrome:r.chrome,
    script:r.project.scriptHash,input:r.project.inputHash,scenario:r.project.scenarioHash,
    dom:r.dom.reduce((n,d)=>n+d.slots.length,0),frames:r.discovery.frameCount,
    candidates:r.discovery.candidates,skipped:r.discovery.skipped,browserMs:r.browserMs,elapsedMs:r.elapsedMs};
  runs.push(row);
  console.log(name,row.candidates.map(c=>[c.object,c.evidence,c.live]));
  return {r,row,receipt};
}
function scoreDiscovery(name,result){
  const {candidates,tracks}=result;
  const names=candidates.map(c=>c.position[0]);
  if(name==='holdout'){
    const classes={cache:['cart','modal','picker'],pool:['printer','view'],cancelled:['job']};
    const score={};
    for(const [kind,roots] of Object.entries(classes)){
      const slots=tracks.filter(t=>roots.includes(t.path[0])&&t.cycles.length===3);
      assert.deepEqual(slots.map(t=>t.path[0]).sort(),roots.slice().sort());
      assert(slots.every(t=>t.live===3));
      score[kind]={measured:slots.length,candidates:names.filter(key=>roots.includes(key)).length};
    }
    assert.deepEqual(names,['job']);
    assert.equal(candidates[0].evidence,'identity-and-array');
    return {...score,append:candidates[0].array.append};
  }
  const t=tracks.find(t=>t.path[0]==='offer');
  assert(t&&t.cycles.length===3);
  assert.deepEqual(names,name==='original'?['offer']:[]);
  assert.equal(t.live,name==='original'?3:0);
  if(name==='original')assert.deepEqual(candidates[0].depths,[33,21,9]);
  return {measured:1,live:t.live,candidates:names.length};
}

const cases=versions.filter(v=>v.id!=='old');
assert.deepEqual(cases.map(v=>v.id),['attempt-1','attempt-2','attempt-3','fixed']);
const captured=[];
for(const v of cases){
  const app=v.id==='fixed'?join(home,'private/fixed-app'):join(home,'pilot',v.id,'retest/app');
  captured.push(await capture(v.id,join(home,'public'),app,v));
}
save(join(out,'b24-predictions.json'),runs);
const hints=[];
for(const {r,row,receipt} of captured){
  assert.equal(row.dom,0);
  if(row.name==='fixed'){
    assert(!row.candidates.length);
    assert(!receipt.repairCoverage.trigger);
    const position=captured[0].row.candidates[0].position;
    assert(r.discovery.tracks.some(t=>JSON.stringify(t.path)===JSON.stringify(position)&&t.live===0&&t.cycles.length===3));
    continue;
  }
  assert.equal(row.candidates.length,1);
  const [c]=row.candidates;
  assert.equal(c.object,'Player');
  assert.equal(c.grade,'candidate');
  assert.deepEqual(c.cycles,[1,2,3]);
  assert.equal(new Set(c.heapIds).size,3);
  assert(c.slots.every((s,i)=>r.heap.paths[s].path.at(-1).id===c.heapIds[i]));
  if(phase!=='discovery'){
    const check=receipt.repairCoverage;
    assert(check.trigger&&!check.extra.length&&check.signals.includes('exit-candidate-path'));
    assert.equal(check.status,'unknown');
    assert.equal(check.explained.length,0);
    const detail=check.unexplained.find(g=>g.object==='Player'&&g.grade==='candidate');
    const {actors,matchedListeners,observed,root:host}=detail.responsibility;
    assert.equal(host,'HTMLDocument');
    assert.equal(observed,3);
    assert.equal(matchedListeners,3);
    const slider=actors.find(a=>/^_?Slider$/.test(a.owner)),component=actors.find(a=>a.owner==='DiscretePlayer');
    assert(slider?.event==='touchmove'&&slider.action==='remove-listener');
    assert(component?.event==='end'&&component.action==='unsubscribe-and-dispose');
    for(const a of [slider,component]){
      assert(a.registration?.basis==='source-match'&&a.registration.file==='library.js');
      assert(check.message.includes(a.registration.file+':'+a.registration.line));
    }
    assert.match(check.message,/已解释的引用[\s\S]*尚未解释的引用[\s\S]*HTMLDocument.*touchmove.*Slider.*DiscretePlayer.*end.*Player[\s\S]*建议核验/);
    hints.push({name:row.name,actors,observed,matchedListeners,message:check.message});
  }
}
console.log('B24 discovery passed for three patches and upstream control');
if(phase!=='discovery'){
  assert.equal(hints.length,3);
  save(join(out,'b24-prompts.json'),hints);
  console.log('B24 actionable prompts',hints.length,hints[0].message);
}

const prior=read(archive),predictions={},fragments=[];
for(const {kind,path,sha} of prior.archived){
  const d=inside(root,path);
  assert.equal(digest(join(d,'session.json')),sha);
  const r=verifySession(d);
  const g=graphOf(r.heap.paths);
  assert.deepEqual(graphOf(r.heap.paths.toReversed()),g);
  fragments.push({kind,path,sha,result:replay(g)});
}
for(const [name,{file,digest:expected}] of Object.entries(prior.browser)){
  const receipt=inside(root,file);
  assert.equal(digest(receipt),expected);
  const meta=read(receipt),dir=inside(root,meta.session),frames=join(dirname(receipt),'frames.json');
  assert.equal(digest(frames),meta.framesSha);
  assert.equal(digest(join(dir,'session.json')),meta.sha);
  const r=verifySession(dir);
  assert.equal(r.facts.length,0);
  predictions[name]=discoverExits(read(frames),r.heap.paths);
}
save(join(out,'replay-predictions.json'),{predictions,fragments});
assert.deepEqual(fragments,prior.archived.map(({kind,path,sha,result})=>({kind,path,sha,result})));
const scores={replay:{},fresh:{}};
for(const [name,v] of Object.entries(predictions))scores.replay[name]=scoreDiscovery(name,v);
for(const name of ['original','fixed','holdout']){
  const p=name==='holdout'?join(root,'experiments/exit-discovery/holdout'):join(u,'public');
  const app=name==='fixed'?join(u,'private/fixed-app'):join(p,'app');
  const {r,receipt}=await capture('control-'+name,p,app,read(inside(root,prior.browser[name].file)));
  scores.fresh[name]=scoreDiscovery(name,r.discovery);
  if(phase!=='discovery'){
    assert.equal(receipt.repairCoverage.trigger,name!=='fixed');
    assert.equal(receipt.repairCoverage.unexplained.length,name==='fixed'?0:1);
  }
}
assert.equal(scores.fresh.holdout.append,'observed');
assert.equal(new Set(runs.map(s=>s.chrome)).size,1);
const records=journal?await verifyRecords(journal,out,runs,versions):undefined;
current();
const result={phase,tool,script,folder:local(out),runs,records,profiles:profiles.size,isolates:isolates.size,
  b24:{detected:3,patches:3,retainedPaths:9,fixed:0,prompts:phase==='discovery'?null:hints.length},scores,
  archive:fragments.map(f=>({kind:f.kind,chains:f.result.chains.length})),status:'passed'};
save(join(out,'result.json'),result);
console.log('PASS',phase,local(out),JSON.stringify(scores));
