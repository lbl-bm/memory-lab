import assert from 'node:assert/strict';
import { join,resolve,relative } from 'node:path';
import { readFileSync,readdirSync,existsSync } from 'node:fs';
import { read } from './offline.mjs';
import { hash } from '../../src/config.mjs';
import { assessOwnership,projection } from '../../src/ownership-report.mjs';

const clean = x=>JSON.parse(JSON.stringify(x));
export const digest = file=>hash(readFileSync(file));
export const modes=['baseline','B','C','D'];
export const appRoot=(start,id,side='old')=>resolve('runs',id==='VS02'?start.inputs[id][side]:
  join(start.inputs[id].root,id==='H01'?'sealed-'+side+'/handsontable/src':side));
export const tag=read(new URL('../timer-identity/transfer/result.json',import.meta.url));
export const cases=['VS02','H01','H02','H03'];

function diff(row,old) {
  assert.ok(row.actions && row.sibling && !row.pageErrors && !row.missing.length);
  const [warm,...rounds]=row.cycles;
  assert.equal(row.reopened,warm.ids[0]);
  assert.ok(rounds.length===3 && rounds.every(c=>c.ids[0]===row.reopened));
  assert.equal(new Set([...warm.ids,...rounds.map(r=>r.ids[1])]).size,5);
  const labels=[...warm.ids,...rounds.map(r=>r.ids[1])];
  const facts=labels.map((label,i)=>({label,role:i===0?'live':i===1?'warmup':'retired',
    phase:i<=1?'warmup':'return-'+(i-1),alive:row.live.includes(label),...(i>=2?{ended:true}:{})}));
  if (row.probe && row.completed) assert.deepEqual(row.lifecycle,facts);
  assert.ok(row.live.includes(warm.ids[0]));
  assert.ok(old?row.retained:row.released);
  return {facts,checks:row.cycles.length,controls:[row.cycles.map(c=>c.ids),row.reopened]};
}

function appReceipt(id,dir,side,name,on) {
  const evidence=join(dir,'evidence');
  const file=id==='H03'?join(dir,tag[side].experiment,'record',name,'receipt.json'):join(evidence,name+'.json');
  const r=read(file);
  assert.equal(r.name,name);
  assert.equal(r.status,'completed');
  assert.ok(r.browser.chromiumSandbox || (r.isolation.chromiumSandbox && !r.isolation.noSandboxFlag));
  assert.equal(r.samples.length,5);
  assert.ok(r.samples.every((s,i)=>s.forcedGC && s.cycle===Math.min(3,i)));
  let m=r, sources=r.sources, prediction=r.prediction, budget=r.projection, controls,checks;
  if (id==='H01') {
    m=r.measurement;
    assert.ok(!r.pageErrors.length && !r.consoleErrors.length && !r.blocked.length && r.probe===on);
    controls=[...r.rounds,r.reopen];
    checks=controls.length;
    assert.deepEqual(controls.map(c=>c.phase),['warmup','return-1','return-2','return-3','reopen']);
    for (const round of controls) {
      assert.ok(round.returned.lastClose.destroyed && round.returned.lastClose.detached && round.returned.peerLive);
      assert.ok([round.tempEdit,round.peerEdit,round.restored].every(e=>e.modelAndCellMatched && e.editorFocused));
    }
    if (on) {
      ({sources,budget}=read(join(evidence,name+'-verification.json')));
      prediction=read(join(evidence,name+'-prediction.json'));
    }
  } else if (id==='H02') {
    assert.ok(!r.errors.length && r.isolation.profileRemoved && r.isolation.navigations.length===1);
    assert.ok(r.on===on && r.business.length===13 && r.business.every(b=>b.pass));
    controls=r.business.map(({name,state:{pageId,probe,...state}})=>[name,state]);
    checks=13;
    for (const f of r.facts) assert.ok(f.opening.attached && (!f.ended ||
      (f.closure.trusted && f.closure.detached && f.closure.restored && f.closure.noEditor && f.closure.panelHidden && f.closure.saved)));
  } else {
    const get=stem=>read(join(file,'..',stem+'.json'));
    m=get('terminal');
    assert.deepEqual(m.facts,r.facts);
    assert.ok(r.arm===(on?'on':'off') && !r.errors.length && !r.pageErrors.length && !r.consoleErrors.length);
    assert.ok(r.mainWorlds.length===1 && r.isolation.temporaryProfileRemoved && r.business.length===25);
    assert.ok(r.reopen.excluded && r.reopen.restored && r.reopen.steps.length===4);
    assert.ok(r.closure.every((e,i)=>e.mounted && e.generation===i && e.ended===!!i && e.destroyCalls===Number(!!i)));
    controls=[...r.business,...r.reopen.steps].map(b=>[b.step,b.action]);
    checks=29;
    if (on) { sources=get('sources'); prediction=get('ranking'); budget=get('projection'); }
  }
  return {file,checks,controls,version:r.browser.version,ms:r.elapsedMs,facts:m.facts,
    hashes:r.digests??r.hashes??r.bundles,probe:on?{journal:m.journal,counts:m.counts,report:m.report,sources,prediction,budget}:null};
}

export function auditProbe(p,facts,root) {
  const {journal,counts,report,sources,prediction,budget}=p;
  assert.equal(journal.at,'followup');
  assert.equal(journal.errors,0);
  assert.equal(journal.rows.length,facts.length);
  assert.equal(new Set(journal.rows.map(r=>r.label)).size,facts.length);
  assert.equal(new Set(journal.rows.map(r=>r.identity)).size,facts.length);
  for (const r of journal.rows) {
    const f=facts.find(item=>item.label===r.label);
    assert.ok(f && f.alive===r.alive && (f.objectId===undefined || f.objectId===r.objectId));
  }
  assert.deepEqual(clean(projection(counts,report,journal)),budget);
  const {resources,events,identitiesUpperBound}=budget.used;
  assert.ok(resources<=512 && events<=2048 && identitiesUpperBound<=4096);
  assert.deepEqual(clean(assessOwnership(journal,sources,facts)),prediction);
  assert.ok(prediction.top.length<=3);
  for (const g of prediction.top) for (const proof of g.instances) {
    const watched=journal.rows.find(row=>row.label===proof.label);
    assert.equal(watched.identity,proof.identity);
    if (proof.timer) {
      const event=journal.timers.rows.find(t=>t.ticket===proof.timer);
      assert.deepEqual(event.registered,event.final);
      assert.equal(event.final.target,watched.identity);
      assert.equal(event.final.member,proof.member);
      assert.equal(event.final.wrapper,proof.owner);
      if (proof.previous) {
        const parent=journal.timers.rows.find(t=>t.ticket===proof.previous);
        assert.equal(event.parent,parent.ticket);
        assert.ok(parent.state==='completed' && parent.firedAt<event.queuedAt && event.queuedAt<parent.endedAt);
        assert.equal(parent.delivered.target,event.final.target);
      }
    } else {
      const holder=watched.links.find(l=>l.seq===proof.holder);
      assert.ok(holder.after==='present' && holder.ids.value===proof.member);
      if (proof.storageWrite) {
        assert.equal(holder.storage.seq,proof.storageWrite);
        assert.equal(holder.storage.ids.value,proof.member);
        assert.deepEqual(holder.proof.watch,holder.proof.final);
        const {receiver,related}=holder.proof.final;
        assert.equal(receiver,watched.identity);
        assert.ok(journal.rows.some(s=>s.identity===related.identity && s.objectId===related.objectId && s.alive));
      }
    }
  }
  for (const s of Object.values(sources)) {
    const source=readFileSync(join(root,s.file),'utf8');
    assert.equal(hash(source),s.sourceHash);
    assert.equal(source.slice(0,s.start).split('\n').length,s.line);
  }
}

export function auditSlots(facts,q) {
  assert.equal(q.slots.length,facts.length);
  const ids=new Set();
  for (const [i,f] of facts.entries()) {
    const s=q.slots[i];
    assert.equal(s.slot,i);
    assert.equal(!!s.id,f.alive,'weak target mismatch: '+f.label);
    if (!s.id) continue;
    assert.ok(!ids.has(s.id) && q.nodes[s.id]?.id===s.id);
    ids.add(s.id);
    if (s.complete) {
      assert.equal(s.path.at(-1).id,s.id);
      for (const [j,p] of s.path.entries()) {
        assert.equal(p.to?.id,s.path[j+1]?.id);
        assert.ok(q.nodes[p.id]);
      }
    }
  }
}

// The rubric selects the primary subject only AFTER all subjects have been captured.
export const primary=(id,f)=>f.role==='retired' && (id==='H01'?f.label.endsWith('.grid'):id==='H02'?f.subject==='editor':true);
// Retain the first batch's failed report as missing. Never fill its rank,
// budget or time comparison from a subsequent run. New runs remain strict.
const incompleteDigest='c2f808c5c283aafb23c8d1ad51b8c2806d79e8d8c859f110cd7ea9d40d4e23e7';
export function loadBatch(home,batch) {
  const start=read(join(home,'start.json')),dir=join(home,batch);
  const {id,side,heap,errors,vs}=read(join(dir,'batch.json'));
  const partial=!!vs && errors.length===1 && digest(vs)===incompleteDigest;
  if (!partial) assert.ok(!errors.length,errors.join('\n'));
  assert.ok(!existsSync(join(dir,'scratch')));
  const workbench=id==='VS02'?read(vs).cases[0]:null;
  if (partial) {
    const failed=workbench.trials.filter(r=>!r.completed);
    assert.equal(failed.length,1);
    const [r]=failed;
    assert.ok(heap && r.side==='fixed' && r.probe && r.repeat===3 && !r.evidence && !r.projection);
    assert.equal(r.error,'report-mismatch:timerRecords');
    assert.throws(()=>projection(r.counts,r.report,r.journal),/report-mismatch:timerRecords/);
  }
  const rows=[];
  for (const name of readdirSync(join(dir,'sidecars')).sort()) {
    const on=name.includes('on-'),rep=Number(name.at(-1));
    const arm=on?heap?'D':'C':heap?'B':'baseline';
    const version=workbench?name.startsWith('before-')?'old':'fixed':side;
    const old=version==='old';
    const folder=join(dir,'sidecars',name);
    const meta=read(join(folder,'capture.json'));
    assert.equal(meta.name,name);
    assert.equal(meta.shots.length,heap?3:0);
    let data;
    if (workbench) {
      const r=workbench.trials.find(r=>r.side===(old?'before':'fixed') && r.repeat===rep && r.probe===on);
      const build=(on?workbench.instrumented:workbench.builds)[r.side];
      assert.ok(workbench.parentVerified && meta.isolate===r.isolate);
      if (!partial) assert.ok(workbench.parity && r.completed);
      assert.equal(r.blocked,0);
      if (on && !partial) assert.equal(r.review.status,'verified');
      assert.equal(build.sha,start.inputs.VS02[version]);
      assert.deepEqual([build.node,build.npm],['22.21.1','10.9.4']);
      assert.equal(Object.keys(build.locks).length,3);
      data={file:vs,ms:r.ms,version:r.chrome,hashes:{'/app.js':build.hashes.js},...diff(r,old),
        error:r.error,probe:on && r.completed?{journal:r.journal,sources:r.sources,report:r.report,counts:r.counts,budget:r.projection,prediction:r.evidence}:null};
    } else data=appReceipt(id,dir,version,name,on);
    const {facts,probe,ms,controls,checks,file,hashes}=data;
    assert.ok(ms>0 && ms<=120000 && data.version===start.runtime.chrome);
    const main=facts.filter(f=>primary(id,f));
    const peers=facts.filter(f=>['live','companion'].includes(f.role));
    assert.equal(peers.length,({VS02:1,H01:7,H02:2,H03:1})[id]);
    assert.ok(peers.every(f=>f.alive && !f.ended));
    assert.equal(main.length,3);
    assert.equal(new Set(main.map(f=>f.phase)).size,3);
    assert.ok(main.every(f=>f.ended && f.alive===old));
    if (id==='H02') assert.ok(facts.filter(f=>f.role==='retired' && f.subject==='document').every(f=>f.alive===old));
    if (on && !data.error) auditProbe(probe,facts,appRoot(start,id,version));
    let offline,display,q;
    if (heap) {
      offline=read(join(folder,'offline.json'));
      assert.ok(offline.hashesVerified);
      const displayed=join(folder,'display.json'),queried=join(folder,'query.json');
      if (offline.detection.status==='ok' && !offline.detection.displayError) {
        assert.equal(digest(displayed),offline.detection.displayHash);
        display=read(displayed);
        assert.equal(display.length,offline.detection.groups);
      }
      if (offline.query.status==='ok') {
        assert.equal(digest(queried),offline.query.digest);
        q=read(queried);
        auditSlots(facts,q);
      }
      assert.ok(meta.scripts.some(s=>s.file===(id==='H01'?'/grid.js':'/app.js')));
      for (const s of meta.scripts) {
        const expected=hashes[s.file]??hashes[s.file.slice(1)];
        if (expected) assert.equal(expected,s.sha256);
      }
    }
    rows.push({id,side:version,arm,rep,name,meta,facts,probe,ms,controls,checks,folder,offline,display,q,error:data.error,
      file:relative(process.cwd(),file).replaceAll('\\','/'),hashes});
  }
  return rows;
}

export function load(home,ids=cases) {
  const rows=ids.flatMap(id=>readdirSync(home,{withFileTypes:true}).filter(b=>b.isDirectory() && b.name.startsWith(id+'-'))
    .flatMap(b=>loadBatch(home,b.name)));
  for (const key of ['profile','isolate']) assert.equal(new Set(rows.map(r=>r.meta[key])).size,rows.length,key);
  for (const id of ids) for (const side of ['old','fixed']) {
    const group=rows.filter(r=>r.id===id && r.side===side);
    assert.deepEqual(group.map(r=>r.arm+r.rep).sort(),modes.flatMap(m=>[1,2,3].map(i=>m+i)).sort());
    for (const r of group) {
      const signature=x=>x.facts.map(f=>[f.label,f.phase,f.role,!!f.ended,f.alive]);
      assert.deepEqual(signature(r),signature(group[0]));
      assert.deepEqual(r.controls,group[0].controls);
    }
  }
  return rows;
}
if (process.argv[1]===import.meta.filename) {
  const [home,...batches]=process.argv.slice(2);
  for (const batch of batches) console.log(batch,loadBatch(home,batch).length);
  if (!batches.length) console.log('verified',load(home).length,'sessions');
}
