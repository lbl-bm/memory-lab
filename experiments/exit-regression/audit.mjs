// Offline reconciliation. Read existing sealed sessions and journal shards.
// No browser, release build, or independent acceptance run is started here.
import assert from 'node:assert/strict';
import {join,dirname} from 'node:path';
import {buildInfo,digest,inside,read,root} from '../../toolbox/lib.mjs';
import {inspectReceipt,verifySession} from '../../toolbox/review.mjs';
import {readJournal} from '../../toolbox/natural/read.mjs';
import {reportJournal} from '../../toolbox/natural/report.mjs';
import {checkTypes} from './types.mjs';

const folder=inside(root,process.argv[2]);
const study=read(join(folder,'result.json')),plan=read(join(folder,'plan.json'));
assert.equal(study.phase,'natural');
assert.equal(study.status,'passed');
assert.equal(study.tool.digest,buildInfo(true).digest);
assert.equal(plan.script,digest(join(import.meta.dirname,'regress.mjs')));
assert.equal(plan.study,digest(join(root,'experiments/active-check-ab/screen-24.json')));
assert.deepEqual(study.runs.map(s=>s.name),['attempt-1','attempt-2','attempt-3','fixed',
  'control-original','control-fixed','control-holdout']);
const cases=[],profiles=new Set(),isolates=new Set();
for(const row of study.runs){
  const dir=inside(root,row.session),r=verifySession(dir);
  assert.equal(r.tool.digest,study.tool.digest);
  assert.equal(digest(join(dir,'session.json')),row.sessionHash);
  const receipt=inside(root,row.receipt);
  assert.equal(digest(receipt),row.sha);
  const sealed=read(receipt),fresh=inspectReceipt(dir,{after:true});
  const ticket=read(join(dirname(receipt),'ticket.json'));
  assert.deepEqual(fresh.repairCoverage.hints,sealed.repairCoverage.hints);
  assert.equal(fresh.repairCoverage.message,ticket.check.message);
  assert.deepEqual(row.candidates,r.discovery.candidates);
  assert.equal(r.discovery.frameCount,13);
  assert.equal(r.facts.length,0);
  assert.equal(r.peer,'checked');assert.equal(r.reopen,'checked');
  profiles.add(r.profile);isolates.add(r.isolate);
  const meta=read(join(dir,'sidecars/capture/capture.json'));
  const paths=row.candidates.flatMap(c=>c.slots.map((slot,i)=>{
    const p=r.heap.paths[slot];
    assert.equal(p.status,'observed-path');
    assert.equal(p.id,c.heapIds[i]);
    assert.equal(p.path.at(-1).id,p.id);
    if(p.responsibility?.listener){
      const x=p.responsibility;
      assert(p.path.some(n=>n.id===x.wrapper&&n.type==='closure'));
      assert.equal(x.wrapper,x.listener.callback);
      assert(meta.finalListeners.rows.some(l=>l.callback===x.wrapper&&l.target===x.listener.target&&l.event===x.listener.event));
    }
    return p;
  }));
  const owners=fresh.repairCoverage.unexplained.flatMap(g=>g.responsibility?.actors??[]);
  const dom=r.dom.flatMap(d=>d.slots).length;
  if(row.name.startsWith('attempt-')){
    assert.equal(dom,0);
    assert(fresh.repairCoverage.trigger&&!fresh.repairCoverage.extra.length);
    assert(paths.every(p=>p.path.at(-1).name==='Player'&&p.responsibility?.listener.event==='touchmove'));
    assert(owners.some(a=>/^_?Slider$/.test(a.owner)&&a.registration?.line===36984&&a.cleanup?.line===37079));
    assert(owners.some(a=>a.owner==='DiscretePlayer'&&a.event==='end'&&a.registration?.line===71612));
  }
  cases.push({name:row.name,session:row.sessionHash,script:r.project.scriptHash,dom,frames:meta.exitFrames.length,
    candidates:row.candidates.map(c=>({object:c.object,evidence:c.evidence,cycles:c.cycles,heapIds:c.heapIds})),
    paths:paths.length,matchedListeners:paths.filter(p=>p.responsibility?.listener).length,
    trigger:fresh.repairCoverage.trigger,responsibility:owners.map(a=>[a.owner,a.event,a.registration?.line,a.cleanup?.line])});
}
assert.equal(profiles.size,7);assert.equal(isolates.size,7);
const patches=cases.filter(c=>c.name.startsWith('attempt-'));
assert.equal(new Set(patches.map(c=>c.script)).size,3);
const holdout=study.runs.at(-1),controls=verifySession(inside(root,holdout.session)).discovery;
const count=keys=>{
  const measured=controls.tracks.filter(t=>keys.includes(t.path[0])&&t.live===3&&t.cycles.length===3);
  assert.equal(measured.length,keys.length);
  return [controls.candidates.filter(c=>keys.includes(c.position[0])).length,measured.length];
};
const journal=readJournal(join(folder,'journal'),'replay');
checkTypes(journal.events);
assert.deepEqual(reportJournal(journal),read(join(folder,'observations.json')).stats);
assert.equal(journal.events.length,study.records.registered);
assert.equal(readJournal(join(folder,'journal')).events.length,0);
const output={tool:study.tool.digest,result:digest(join(folder,'result.json')),cases,
  b24:{detected:patches.filter(c=>c.paths===3).length,actionable:patches.filter(c=>c.trigger&&c.responsibility.length>=2).length,
    matchedListeners:patches.reduce((n,p)=>n+p.matchedListeners,0),fixedTriggered:cases[3].trigger},
  controls:{cache:count(['cart','modal','picker']),pool:count(['printer','view']),cancelled:count(['job'])},
  journal:journal.counts,issues:journal.issues,agentAcks:journal.events.filter(e=>e.state==='context-ack').length,
  verdicts:journal.events.filter(e=>e.type==='verification').map(e=>e.verdict)};
assert.deepEqual(output.b24,{detected:3,actionable:3,matchedListeners:9,fixedTriggered:false});
assert.deepEqual(output.controls,{cache:[0,3],pool:[0,2],cancelled:[1,1]});
console.log(JSON.stringify(output,null,2));
