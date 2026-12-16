import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash } from '../../src/config.mjs';
import { load } from '../../experiments/memlab-route/receipts.mjs';
import { evidence, timing } from '../../experiments/memlab-route/evidence.mjs';
import { compile } from '../../experiments/memlab-route/report.mjs';
import { siteList } from '../../toolbox/run.mjs';
import { root, portable, read } from '../../toolbox/lib.mjs';

export function oldRow(r) {
  const {slots}=evidence(r),primary=slots.filter(s=>s.primary);
  const peers=slots.filter(s=>['companion','live'].includes(s.role));
  const top=r.probe?siteList(r.probe.prediction,r.probe.sources):null;
  const t=timing(r);
  return {id:r.id,side:r.side,rep:r.rep,status:'completed',
    mode:({baseline:'baseline',B:'heap',C:'probe',D:'combined'})[r.arm],
    receipt:r.file,profile:r.meta.profile,isolate:r.meta.isolate,
    signature:hash(JSON.stringify([r.controls,r.facts.map(f=>[f.phase,f.label,f.alive])])),
    subjects:primary.length,retained:primary.filter(s=>s.alive).length,
    peerAlive:!!peers.length&&peers.every(s=>s.alive),peerBehavior:'checked',reopen:'checked',
    defaultEndpoint:r.q?primary.filter(s=>s.endpoint).length:null,
    defaultOnPath:r.q?primary.filter(s=>s.appears).length:null,
    observedPaths:r.q?primary.filter(s=>s.usable).length:null,
    joined:r.probe&&r.q?primary.filter(s=>s.joins.length).length:null,
    domLeads:null,blamedControls:slots.some(s=>s.blamed && s.role!=='retired'),
    blamedReleased:slots.some(s=>!s.alive && s.blamed),top,
    browserMs:t.browser,evidenceMs:t.throughQuery,snapshotBytes:t.bytes,shots:r.meta.shots.length};
}

export function replayLegacy(id,folder) {
  assert.match(folder,/^runs\/route-[a-zA-Z0-9_-]+$/);
  assert.equal(resolve(process.cwd()),root,'Legacy runs must be reviewed at repo root');
  const home=resolve(root,folder);
  assert.deepEqual(read(join(home,'start.json')).ids,[id]);
  assert.equal(read(join(home,'end.json')).ok,true);
  const output=compile([[home,[id]]]);
  for (const [file,text] of Object.entries(output)) {
    assert.equal(readFileSync(join(home,file),'utf8'),text,'Legacy report mismatch');
  }
  const result=read(join(home,'results.json'));
  assert.deepEqual(result.partial,[]);
  return {folder,inputs:result.inputs[0],versions:result.applications[id],
    rows:load(home,[id]).map(oldRow)};
}

export function runLegacy(id,dir) {
  const scripts=join(root,'experiments/memlab-route');
  const result=spawnSync(process.execPath,[join(scripts,'run.mjs'),id],{
    cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:8*1024**2});
  writeFileSync(join(dir,'runner.log'),(result.stdout??'')+'\n'+(result.stderr??''),{flag:'wx'});
  const folder=result.stdout?.match(/^Receipt (.*)$/m)?.[1]?.trim();
  assert(folder && result.status===0,'Incomplete legacy run, inspect runner.log');
  execFileSync(process.execPath,[join(scripts,'report.mjs'),folder],{cwd:root,windowsHide:true});
  return replayLegacy(id,portable(folder).slice(portable(root).length+1));
}
