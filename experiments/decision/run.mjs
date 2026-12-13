import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gunzipSync, gzipSync } from 'node:zlib';
import { file, hash, read, seal, unseal } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { validate, manifest as m, local, intake, trackContext, heapFile } from './protocol.mjs';
import { analyze } from './engines.mjs';
import { observe, score } from './evaluator/score.mjs';

const source = name=>file('experiments/collaboration/'+name);
function code() {
  const list = ['src/cli.mjs','src/candidates.mjs','src/experiment/tools.mjs','src/experiment/command.mjs',
    'experiments/triplet/terminal.mjs','experiments/triplet/screen.mjs','pnpm-lock.yaml',
    ...['runtime.mjs','slot-capture.mjs','cases.json','pnpm-lock.yaml'].map(n=>'experiments/collaboration/'+n),
    ...['protocol.mjs','run.mjs','engines.mjs','evaluator/score.mjs'].map(n=>'experiments/decision/'+n)];
  return Object.fromEntries(list.map(n=>[n,hash(file(n))]));
}

function capture(raw,build) {
  const dir = mkdtempSync(join(raw,'record-'));
  const pkg = source('extensions/'+build+'/node_modules/@tiptap/core/');
  const version = read(join(pkg,'package.json')).version;
  assert.equal(version,read(source('cases.json'))[1][build].core);
  const driver = source(m.calibration.driver);
  const timings = [];
  for (const extra of [[],['--without-probe']]) {
    const start = performance.now();
    const child = spawnSync(process.execPath,[...m.runtime.captureFlags,driver,build,dir,...extra],
      {cwd:dir,timeout:m.calibration.timeoutMs,env:{TZ:m.runtime.timezone},encoding:'utf8'});
    assert.equal(child.status,0,child.error?.message || child.stderr?.slice(-800));
    timings.push(Math.round(performance.now()-start));
  }
  const report=read(join(dir,'report.json')), series=read(join(dir,'series.json')), owners=read(join(dir,'owners.json'));
  assert.equal(report.status,'completed');
  assert.equal(report.captureKind,'node-v8-jsdom');
  assert.equal(series.identity.kind,'same-isolate');
  assert.equal(series.identity.asserted,true);
  assert.equal(series.identity.epochId,report.runId);
  assert.equal(owners.epochId,report.runId);
  assert.deepEqual(series.points.map(p=>[p.phase,p.cycle]),m.tracks.returns.points);
  assert.deepEqual(owners.checkpoints.map(p=>[p.phase,p.cycle]),m.tracks.returns.points);
  const session = { epoch:report.runId, actions:digest([intake.cases.find(c=>c.id===m.calibration.case),
    m.calibration,hash(driver),hash(source('runtime.mjs'))]), build:hash(join(pkg,'dist/index.cjs')),
    lock:hash(source('pnpm-lock.yaml')),runtime:m.runtime, v8:process.versions.v8 };
  const contexts = Object.entries(m.tracks).map(([track,spec])=>{
    const heaps = spec.points.map(([phase,cycle])=>{
      const path=heapFile(dir,{phase,cycle});
      const original=phase==='target' ? report.artifacts.find(a=>a.phase===phase) :
        owners.checkpoints.find(c=>c.phase===phase && c.cycle===cycle);
      const sha256=hash(path);
      assert.equal(sha256,original.sha256);
      return {phase,cycle,sha256,bytes:statSync(path).size};
    });
    return trackContext(heaps,track,session);
  });
  const controls = ['oracle.json','without-probe.json','owners.json'].map(n=>hash(join(dir,n)));
  return {dir,session,contexts,controls,timings};
}

export function verify(directory) {
  const info = validate();
  const record = unseal(directory,'decision'), keys = unseal(directory,'labels');
  assert.equal(record.protocol,info.protocol);
  assert.deepEqual(record.code,code(),'Analyzer or scorer sources changed');
  const path = join(directory,'predictions.json.gz');
  assert.equal(hash(path),record.predictions);
  const bundle=JSON.parse(gunzipSync(readFileSync(path),{maxOutputLength:32*1024**2}));
  assert.equal(record.preflight,digest(bundle.groups.map(g=>[g.tracks.map(t=>t.context),g.controls])));
  assert.equal(record.labels,hash(join(directory,'labels.json')));
  const result = score(bundle,keys);
  assert.deepEqual(result,unseal(directory,'review'));
  return {status:result.status,directory,scope:result.scope,upstreamControlMatched:result.upstreamControlMatched,
    tracks:result.rows.map(row=>[row.build,row.track,row.attempts.map(a=>[a.arm,a.mode,a.status])]),
    decision:result.investment,strictComparativeVerdict:null};
}

export function run(manifest,output) {
  const info=validate(manifest);
  assert.equal(process.versions.node,m.runtime.node);
  assert.equal(read(source('node_modules/jsdom/package.json')).version,m.runtime.jsdom);
  assert.equal(read(file('node_modules/memlab/package.json')).version,m.arms.A.version);
  assert.equal(read(file('package.json')).version,m.arms.B.version);
  const parent=resolve(output);
  mkdirSync(parent,{recursive:true});
  const directory=realpathSync(mkdtempSync(join(parent,'decision-')));
  const raw=mkdtempSync(join(directory,'temp-'));
  const record={protocol:info.protocol,code:code(),runtime:m.runtime,versions:m.arms};
  try {
    const captures=m.calibration.builds.map(b=>capture(raw,b));
    record.preflight=digest(captures.map(c=>[c.contexts,c.controls]));
    const groups=captures.map(c=>({session:c.session,controls:c.controls,captureMs:c.timings,
      tracks:c.contexts.map(ctx=>analyze(c.dir,raw,ctx))}));
    const path=join(directory,'predictions.json.gz');
    writeFileSync(path,gzipSync(JSON.stringify({groups})),{flag:'wx'});
    record.predictions=hash(path);
    const keys=captures.map(c=>{
      assert.deepEqual(c.controls,['oracle.json','without-probe.json','owners.json'].map(n=>hash(join(c.dir,n))));
      for (const ctx of c.contexts) for (const h of ctx.heaps) assert.equal(hash(heapFile(c.dir,h)),h.sha256);
      return observe(c.dir,c.session.epoch);
    });
    assert.deepEqual(record.code,code());
    record.labels=seal(directory,'labels',keys);
    seal(directory,'decision',record);
    seal(directory,'review',score({groups},keys));
    return verify(directory);
  } finally { rmSync(raw,{recursive:true,force:true}); }
}
