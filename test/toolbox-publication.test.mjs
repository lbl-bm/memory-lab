import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readdirSync,readFileSync} from 'node:fs';
import {digest,read,root} from '../toolbox/lib.mjs';

const home=join(root,'benchmarks/frontend-v1/reports');
const reports=readdirSync(home,{recursive:true}).filter(path=>path.endsWith('result.json'));
const sum=(rows,key)=>rows.some(row=>row[key]==='-')?null:rows.reduce((n,x)=>n+Number(x[key]),0);
const med=values=>values.toSorted((a,b)=>a-b)[1];
const location=s=>s.file+':'+s.line;

// Public records allow arithmetic and ranking checks, not a fresh identity audit.
test('frontend-v1 publishes versioned batches',()=>assert(reports.length));
test('the 1.0.0 clean replay matches the measured sources and classifications',()=>{
  const first=read(join(home,'1.0.0/result.json')),clean=read(join(home,'1.0.0-clean/result.json'));
  const check=read(join(home,'reproduction.json'));
  assert.equal(first.originalSha256,check.firstReceipt);
  assert.equal(clean.originalSha256,check.cleanReceipt);
  assert.equal(first.tool.commit,check.source);
  assert.equal(check.uniqueProfiles,first.verifiedSessions+clean.verifiedSessions);
  assert.equal(check.uniqueIsolates,check.uniqueProfiles);
  assert.equal(check.comparedSessions,clean.verifiedSessions);
  for (const s of [first,clean]) {
    assert.equal(s.tool.digest,check.tool);
    assert.equal(s.datasetDigest,check.dataset);
  }
  for (const c of clean.cases) {
    const original=first.cases.find(x=>x.id===c.id);
    assert.deepEqual(c.versions,original.versions);
    assert.equal(c.status,original.status);
    for (const mode of Object.keys(c.data)) {
      for (const field of ['old','fixed','defaultEndpoint','direct','nativeJoin','taggedSessions']) {
        assert.equal(c.data[mode][field],original.data[mode][field]);
      }
    }
    for (const side of ['old','fixed']) {
      const m=check.applications.find(x=>x.id===c.id && x.side===side).instrumented;
      assert.equal(m.first,m.normalizedLF);
      assert.match(m.sites,/^[a-f0-9]{64}$/);
    }
  }
});
for (const path of reports) test('published counts and costs agree with the per-session table '+path,()=>{
  const file=join(home,path),table=join(file,'..','sessions.tsv');
  const report=read(file);
  assert.equal(report.format,'memory-lab-publication/1');
  assert.equal(report.dataset,'frontend-v1');
  assert.equal(report.kind,'known-calibration');
  assert.equal(digest(table),report.tableSha256);
  const [header,...lines]=readFileSync(table,'utf8').trimEnd().split('\n');
  const fields=header.split('\t');
  const rows=lines.map(line=>{
    const values=line.split('\t');
    assert.equal(values.length,fields.length);
    return Object.fromEntries(fields.map((k,i)=>[k,values[i]]));
  });
  for (const r of rows) {
    if (['combined','probe'].includes(r.mode)) {
      assert(Number(r.nativeResources)<=80 && Number(r.resourceDrops)>=0 && Number(r.eventDrops)>=0);
      assert(Number(r.resources)<=512 && Number(r.events)<=2048 && Number(r.identitiesUpperBound)<=4096);
      assert.notEqual(r.topSites,'-');
    } else {
      for (const key of ['nativeResources','resources','events','identitiesUpperBound','topSites']) assert.equal(r[key],'-');
    }
  }
  assert.equal(report.verifiedSessions,rows.length);
  assert.equal(report.snapshots,sum(rows,'shots'));
  assert.equal(report.snapshotBytes,sum(rows,'snapshotBytes'));
  assert.deepEqual(report.paired,report.cases.filter(c=>c.paired).map(c=>c.id));
  assert.deepEqual(report.unresolved,report.cases.filter(c=>!c.paired).map(c=>c.id));
  const sites=new Map(report.sites.map(s=>[s.key,s]));
  const keys=read(join(home,'../evaluator/keys.json'));
  const covers=(row,id)=>{
    const items=row.topSites==='none'?[]:row.topSites.split(',').map(k=>sites.get(k));
    assert(items.length<=3 && items.every(Boolean));
    return keys[id].required.every(options=>items.some(g=>{
      const a=location(g.write),b=location(g.holder);
      return g.distinct===3 && options.includes(a===b?a:a+' > '+b);
    }));
  };
  for (const c of report.cases) {
    const set=rows.filter(r=>r.id===c.id);
    if (c.status==='incomplete') {
      assert(!c.gate && set.length===0);
      continue;
    }
    assert.equal(set.length,24);
    assert.equal(c.controls,set.every(r=>r.peerAlive==='true' && r.peerBehavior==='checked' && r.reopen==='checked'));
    assert.equal(c.safe,set.every(r=>r.blamedControls==='false' && r.blamedReleased==='false' &&
      (r.side==='old'||['none','-'].includes(r.topSites))));
    for (const side of ['old','fixed']) {
      const timings={};
      for (const mode of ['baseline','heap','probe','combined']) {
        const group=set.filter(r=>r.side===side && r.mode===mode).sort((a,b)=>a.rep-b.rep);
        const summary=c.data[mode];
        assert.deepEqual(group.map(r=>r.rep),['1','2','3']);
        assert.equal(sum(group,'subjects'),9);
        assert.equal(sum(group,'retained'),summary[side]);
        timings[mode]=group.map(r=>Number(r.evidenceMs));
        assert.equal(med(timings[mode]),summary[side+'Ms']);
        if (side!=='old') continue;
        assert.equal(sum(group,'defaultEndpoint'),summary.defaultEndpoint);
        assert.equal(sum(group,'defaultOnPath'),summary.defaultOnPath);
        assert.equal(sum(group,'observedPaths'),summary.direct);
        assert.equal(sum(group,'joined'),summary.nativeJoin);
        const tags=c.paired && ['probe','combined'].includes(mode)?group.filter(r=>covers(r,c.id)).length:null;
        assert.equal(tags,summary.taggedSessions);
      }
      const delta=(a,b)=>med(timings[a].map((v,i)=>v-timings[b][i]));
      assert.equal(delta('probe','baseline'),c.costs[side].probeMinusBaseline);
      assert.equal(delta('combined','heap'),c.costs[side].combinedMinusHeap);
    }
  }
});
