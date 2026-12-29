import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root,read,digest} from '../toolbox/lib.mjs';
import {load,summarize} from '../experiments/large-ui/summary.mjs';

const dir=join(root,'experiments/large-ui');
const studies=['P1','P2','P3'].map(load);
const summary=summarize(studies);
const archive=read(join(dir,'receipts.json'));

test('preserve the inconclusive Monaco control and independently reproduce all admitted inputs',()=>{
  const key=read(join(dir,'fixtures/P1/private/key.json'));
  assert.equal(key.selection2,digest(join(dir,'fixtures/P1/private/selection-2.json')));
  assert.equal(key.earlier.comparison.after.retained,1);
  assert.equal(key.earlier.summarySHA256,digest(join(dir,'preflight/pair-4ZKDF5/summary.json')));
  assert.equal(key.summarySHA256,digest(join(dir,'preflight/pair-WGuRN4/summary.json')));
  const rebuild=read(join(dir,'rebuild.json'));
  for(const s of studies){
    const r=rebuild[s.id];
    assert.equal(r.source,s.pilot.source);
    assert.deepEqual(r.comparison.reasons,[]);
    assert.deepEqual([r.comparison.before.retained,r.comparison.after.retained],[3,0]);
    for(const side of ['old','fixed']){
      assert.equal(r.receipts[side].script,s.controls[side].script);
      assert.notEqual(r.receipts[side].sha,s.controls[side].sha);
    }
  }
});

test('the same public sources were used in three source pilots and nine independent two-stage tickets per case',()=>{
  const hashes=new Set();
  for(const s of studies){
    for(const stage of ['pilot','formal']){
      const c=archive.coverage.find(c=>c.id===s.id&&c.stage===stage);
      const pilot=stage==='pilot';
      const rows=pilot?s.pilot.records:s.records;
      assert.equal(c.source,s.pilot.source);
      assert(c.files>0&&c.sourceBytes>=98304);
      assert.equal(c.members.length,pilot?3:9);
      for(const m of c.members){
        const row=rows.find(r=>r.sha===m.sha);
        assert.equal(row.round,m.round);
        assert(!hashes.has(m.sha));
        hashes.add(m.sha);
        assert(m.bytes<=98304&&m.reads<=22&&m.before+m.evidence<=m.bytes);
        if(m.arm==='A')assert.equal(m.evidence,0);
        if(pilot)assert.equal(m.arm,'A');
        else assert.deepEqual([m.arm,m.reads,m.bytes],[row.arm,row.reads,row.bytes]);
      }
    }
  }
  assert.equal(hashes.size,36);
  const times=stage=>archive.coverage.filter(c=>c.stage===stage).flatMap(c=>c.members);
  assert(Math.max(...times('pilot').map(m=>m.submitted))<Math.min(...times('formal').map(m=>m.opened)));
  const admitted=read(join(dir,'preflight/pair-WGuRN4/summary.json')).receipts.fixed.finished;
  const pilot=archive.coverage.find(c=>c.id==='P1'&&c.stage==='pilot');
  assert(Date.parse(admitted)<Math.min(...pilot.members.map(m=>m.opened)));
});

test('Monaco received-source review is separate from choosing and proving a target',()=>{
  const rows=archive.coverage.find(c=>c.id==='P1'&&c.stage==='formal').members;
  assert.equal(rows.length,9);
  for(const m of rows){
    assert(m.sourcePages.some(p=>p.file.endsWith('/wordHighlighter.js')&&p.line===640&&p.before));
    assert(m.sourcePages.every(p=>p.page<=m.reads&&/^[a-f0-9]{64}$/.test(p.sha)));
  }
  const extra=rows.filter(m=>m.sourcePages.some(p=>p.file.endsWith('/map.js')&&p.line===8));
  assert.equal(extra.length,1);
  const r=studies[0].records.find(r=>r.sha===extra[0].sha);
  assert(r.before.outcome.hit&&r.outcome.hit&&r.outcome.solved&&!r.proof);
  assert.equal(summary.cases[0].arms.C.decisions.clear,3);
});

test('account for all checked sessions, including unsuccessful runs separately',()=>{
  let successes=0,failed=0;
  for(const c of archive.cases){
    const {id,failures,...counts}=c;
    const s=studies.find(s=>s.id===id);
    assert.equal(counts.controls,2);
    assert.equal(counts.default,3);
    const pilots=archive.pilotRepairs.filter(r=>r.id===id);
    assert.equal(pilots.length,counts.pilot);
    for(const r of s.pilot.records.filter(r=>r.repair.status==='released')){
      const p=pilots.find(p=>p.receipt===r.repair.receipt);
      assert.deepEqual([p.status,p.retained,p.peer,p.behavior,p.reopen,p.reasons],['released',0,true,'checked','checked',[]]);
    }
    for(const [kind,rows] of [['draft',s.records.map(r=>r.before)],['final',s.records],['pilot',s.pilot.records]]){
      assert.equal(counts[kind]+failures.filter(f=>f.kind===kind).length,rows.filter(r=>r.repair.receipt).length);
    }
    successes+=Object.values(counts).reduce((a,b)=>a+b);
    failed+=failures.length;
  }
  assert.equal(archive.sessions,successes+failed);
  assert.equal(archive.profiles,successes);
  assert.equal(archive.isolates,successes);
});

test('only pre-test challenges count, and fixes must be paired with correct diagnosis',()=>{
  const main=studies.filter(s=>s.pilot.correct<3);
  assert.deepEqual(summary.primary,main.map(s=>s.id));
  for(const a of ['A','B','C']){
    const group=summary.primaryArms[a];
    const rows=main.flatMap(s=>s.records.filter(r=>r.arm===a));
    assert.equal(group.resolved.after,rows.filter(r=>r.outcome.hit&&r.outcome.solved).length);
    assert(group.verifiedCorrection<=group.diagnosis.gain);
    assert(group.repairGainWithEdit<=group.repair.gain);
    assert.equal(group.totalMs,rows.reduce((sum,r)=>sum+r.ms+(r.repair.ms??0)+(r.repair.buildMs??0),0));
    assert.equal(group.msPerSuccess,group.resolved.after?group.totalMs/group.resolved.after:null);
  }
  for(const s of studies){
    assert.equal(summarize([s]).moreSolved,false);
    assert.equal(summarize([s]).lowerCost,false);
  }
});
