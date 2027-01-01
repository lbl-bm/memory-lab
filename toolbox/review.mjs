import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assessOwnership } from '../src/ownership-report.mjs';
import { route, joins } from '../experiments/memlab-route/evidence.mjs';
import { modes, digest, read, files, artifactHashes } from './lib.mjs';
import { budgetFor,policy,siteList } from './run.mjs';
import { coverage } from './coverage.mjs';
import { discoverExits } from './discovery.mjs';
import { renderCoverage } from './repair-hints.mjs';
import { responsibility } from './responsibility.mjs';

const json=value=>JSON.parse(JSON.stringify(value));
export function fileDigests(dir) {
  assert(!existsSync(join(dir,'scratch')),'Heap staging directory remains');
  return Object.fromEntries(files(dir).map(name=>[name,digest(join(dir,name))]));
}

export function verifySession(dir) {
  const r=read(join(dir,'session.json'));
  assert.equal(r.format,'memory-lab-session/1');
  assert.equal(r.status,'completed','Incomplete session');
  assert.deepEqual(read(join(dir,'checksums.json')),artifactHashes(dir),'Session files changed');
  assert.equal(r.stage,'complete');
  assert(modes.includes(r.mode));
  assert.deepEqual(r.policy,policy);
  assert(r.profile && r.isolate && r.sandbox && r.temporaryProfileRemoved);
  assert(r.browserMs>0 && r.browserMs<=policy.sessionMs);
  assert.equal(r.pageErrors+r.consoleErrors+r.blocked,0);
  assert.deepEqual(r.samples.map(s=>[s.phase,s.cycle,s.forcedGC]),
    [['warmup',0,true],['return-1',1,true],['return-2',2,true],['return-3',3,true],['followup',3,true]]);
  assert.equal(r.reopen,'checked');
  assert.equal(r.behavior.filter(x=>x==='peer').length,r.peer==='checked'?6:0);
  for(const hook of ['action','back']) assert.equal(r.behavior.filter(action=>action===hook).length,5);
  for(const facts of [r.facts,r.related??[]]) {
    if(!facts.length)continue;
    const targets=facts.filter(x=>x.role==='retired');
    assert.deepEqual(targets.map(t=>t.phase),['return-1','return-2','return-3']);
    assert(targets.every(f=>f.ended && typeof f.alive==='boolean'));
    assert.equal(facts.filter(t=>t.role==='warmup').length,1);
    const peers=facts.filter(t=>t.role==='companion');
    assert.equal(peers.length,r.peer==='checked'?1:0);
    assert(peers.every(x=>!x.ended && x.alive));
    assert.equal(facts.length,4+peers.length);
    assert.equal(new Set(facts.map(t=>t.label)).size,facts.length);
  }
  const all=[...r.facts,...r.related??[],...r.dom.flatMap(g=>g.slots)];
  assert.equal(new Set(all.map(t=>t.slot)).size,all.length);
  const probe=['combined','probe'].includes(r.mode);
  assert.equal(!!r.probe,probe);
  if (probe) {
    const {used,shared}=budgetFor(r.probe,r.facts);
    assert.deepEqual(used,r.probe.used);
    assert.deepEqual(shared,r.probe.shared);
    const rank=assessOwnership(r.probe.journal,r.probe.sites,r.facts);
    assert.deepEqual(json(rank),r.probe.rank);
    assert.deepEqual(r.probe.top,siteList(rank,r.probe.sites));
  }
  assert.equal(!!r.heap,['combined','heap'].includes(r.mode));
  if (r.heap) {
    const base=join(dir,'sidecars/capture');
    const meta=read(join(base,'capture.json')),off=read(join(base,'offline.json'));
    assert.equal(r.profile,meta.profile);
    assert.equal(r.isolate,meta.isolate);
    assert.deepEqual(r.shots,meta.shots);
    assert.deepEqual(r.shots.map(s=>s.phase),['A','B','F']);
    assert(r.shots.every(s=>s.bytes>0 && s.bytes<=policy.heapMiB*1024**2 && /^[0-9a-f]{64}$/.test(s.sha256)));
    assert(off.hashesVerified && off.detection.status==='ok' && off.query.status==='ok');
    assert.equal(digest(join(base,'display.json')),off.detection.displayHash);
    assert.equal(digest(join(base,'query.json')),off.query.digest);
    const q=read(join(base,'query.json')),display=read(join(base,'display.json'));
    assert.equal(r.heap.defaultGroups,display.length);
    assert.equal(r.heap.searchMs??0,q.searchMs??0);
    assert.equal(r.heap.paths.length,q.slots.length);
    if(meta.finalListeners){
      for(const p of r.heap.paths){
        if(!p.responsibility)continue;
        const {actors,...recorded}=p.responsibility;
        const projected=responsibility(p.path,meta.finalListeners,()=>undefined);
        const structure=actors.map(({registration,cleanup,ambiguous,...actor})=>actor);
        assert.deepEqual({...recorded,actors:structure},json(projected));
      }
    }
    if(meta.exitFrames||r.discovery){
      assert(!r.facts.length&&!r.related?.length);
      const seen=new Map(),reserved=new Set(all.map(x=>x.slot));
      for(const f of meta.exitFrames)for(const item of f.entries){
        if(item.slot===undefined)continue;
        assert(Number.isSafeInteger(item.slot)&&item.slot>0&&!reserved.has(item.slot));
        if(seen.has(item.id))assert.equal(seen.get(item.id),item.slot);
        seen.set(item.id,item.slot);
      }
      assert.equal(new Set(seen.values()).size,seen.size);
      assert(seen.size<=24);
      for(const slot of seen.values()){
        const s=q.slots[slot],p=r.heap.paths[slot];
        assert.equal(s.slot,slot);
        assert.equal(p.status,!s.id?'collected':route(s)?'observed-path':'insufficient-evidence');
        assert.equal(p.id??null,s.id);
        if(route(s))assert.deepEqual(p.path.map(n=>[n.id,n.type,n.name,n.to]),s.path.map(n=>{
          const {type,name}=q.nodes[n.id];
          return [n.id,type,name.split(' / http')[0],n.to];
        }));
      }
      assert.deepEqual(r.discovery,json(discoverExits(meta.exitFrames,r.heap.paths)));
    }
    for (const fact of all) {
      const s=q.slots[fact.slot],path=r.heap.paths[fact.slot];
      assert.equal(s.slot,fact.slot);
      assert.equal(!!s.id,fact.alive);
      assert.equal(path.endpoint,display.some(g=>g.at(-1).id===s.id));
      assert.equal(path.displayed,display.some(g=>g.some(x=>x.id===s.id)));
      assert.equal(path.status,!s.id?'collected':route(s)?'observed-path':'insufficient-evidence');
      if (path.status!=='observed-path') continue;
      assert.equal(path.id,s.id);
      assert.equal(path.search?.status,s.search?.status);
      assert.deepEqual(path.search?.cut,s.search?.cut);
      assert.deepEqual(path.search?.alternatives?.map(a=>a.edge),s.search?.alternatives?.map(a=>a.edge));
      assert.deepEqual(path.path.map(p=>[p.id,p.to]),s.path.map(p=>[p.id,p.to]));
      assert.deepEqual(path.registrations,json(joins(s,meta)));
    }
  } else assert(!r.shots.length);
  assert(!existsSync(join(dir,'scratch')));
  return r;
}

export function summary(r) {
  const retired=r.facts.filter(f=>f.role==='retired');
  const peer=r.facts.find(f=>f.role==='companion');
  const live=retired.filter(f=>f.alive);
  const observed=live.map(x=>r.heap?.paths[x.slot]).filter(x=>x?.status==='observed-path');
  const roots=r.dom.filter(d=>d.phase!=='warmup').flatMap(d=>d.slots);
  const removed=roots.filter(d=>d.detached && d.alive && !d.connected);
  return {subjects:retired.length||null,retained:retired.length?live.length:null,
    peerAlive:peer?.alive??null,peerBehavior:r.peer,reopen:r.reopen,
    dom:{newRoots:roots.length,removedAndLive:removed.length,
      limited:r.dom.some(d=>d.limited),scope:'unscored-dom-leads'},
    defaultEndpoint:r.heap&&live.filter(f=>r.heap.paths[f.slot].endpoint).length,
    defaultOnPath:r.heap&&live.filter(f=>r.heap.paths[f.slot].displayed).length,
    observedPaths:r.heap&&observed.length,joined:r.heap&&r.probe&&observed.filter(x=>x.registrations.length).length,
    top:r.probe?.top??null,sourceStatus:!r.probe?'not-run':r.probe.top.length?'tagged-write':'insufficient-evidence',
    browserMs:r.browserMs,analysisMs:r.evidenceMs-r.browserMs,elapsedMs:r.elapsedMs,
    snapshotBytes:r.shots.reduce((n,s)=>n+s.bytes,0)};
}

export function compare(before,after) {
  for (const item of [before,after]) assert.equal(item.status,'completed');
  assert.equal(before.tool.digest,after.tool.digest,'Tool revisions differ');
  assert.equal(before.mode,after.mode,'Capture modes differ');
  assert.equal(before.chrome,after.chrome,'Browser versions differ');
  assert.notEqual(before.profile,after.profile,'Reused profile');
  assert.notEqual(before.isolate,after.isolate,'Reused isolate');
  assert.equal(before.project.id,after.project.id,'Project mismatch');
  assert.equal(before.project.scenarioHash,after.project.scenarioHash,'Workflow mismatch');
  assert.deepEqual(before.policy,after.policy);
  assert.deepEqual(before.lifetime,after.lifetime,'Lifetime contracts differ');
  assert.deepEqual(before.behavior,after.behavior);
  assert.equal(before.baselineHash,after.baselineHash,'Business states differ');
  const a=summary(before),b=summary(after);
  const reasons=[];
  if(before.lifetime?.target&&before.lifetime.target!=='release')reasons.push('no-release-contract');
  if (!before.project.revision || !after.project.revision) reasons.push('missing-revision');
  if (before.project.revision===after.project.revision) reasons.push('same-revision');
  if (!before.project.scriptHash || !after.project.scriptHash) reasons.push('unverified-application');
  else if (before.project.inputHash===after.project.inputHash || before.project.scriptHash===after.project.scriptHash)
    reasons.push('same-application');
  if (a.subjects!==3 || b.subjects!==3) reasons.push('missing-instance-declaration');
  if (a.retained!==3) reasons.push('retention-not-reproduced');
  if (b.retained!==0) reasons.push('release-not-confirmed');
  if ([a,b].some(x=>x.peerAlive!==true || x.peerBehavior!=='checked')) reasons.push('unverified-peer');
  if ([a,b].some(x=>x.reopen!=='checked')) reasons.push('missing-reopen');
  return {status:reasons.length?'not-verified':'verified-for-declared-lifetime',
    scope:'Observed collection and declared business checks only. No general diagnosis or patch causality.',
    reasons,before:a,after:b};
}

// Entry point for both automatic intake (including MCP) and draft review.
// A declaration can add a reason to look, never suppress observed evidence.
export function repairReview(report,{draft,identity,sourceRoot,after=false}={}){
  const check=coverage(report,{identity,sourceRoot,after});
  const extra=['identity','paths'].filter(k=>typeof draft?.risk?.[k]==='string'&&draft.risk[k].trim());
  if(draft?.decision==='unknown')extra.push('uncertain');
  const trigger=check.signals.length>0;
  const trial=trigger||extra.length>0;
  const level=!trial||after&&report.heap?null:after?3:2;
  const action=!trial?'暂无试跑触发证据。缺少目标或图数据时保留未知。':
    check.generations.candidate?'先确认候选确应释放，再逐项核对清理责任。复测三代回收、活跃同伴与重开。':
    !check.generations.target||check.gaps.includes('identity-unconfirmed')?
      '先绑定实际操作对象和活跃同伴，再试跑弱引用释放检查。':
    !after?'试跑原版和补丁版的弱引用释放检查，核对同伴与重开。':
    report.heap?'核对未解释的回调与登记点，调整后重新试跑。':'仍有存活对象，按需采集完整堆核对残留路径。';
  return {...check,trigger,extra,level,action,...renderCoverage(check,action)};
}

export function inspectReceipt(directory,options) {
  const dir=resolve(directory);
  const report=verifySession(dir);
  return {directory:dir,tool:report.tool,project:report.project,mode:report.mode,status:'completed',
    summary:summary(report),exitDiscovery:report.discovery&&(({tracks,...result})=>result)(report.discovery),
    repairCoverage:repairReview(report,options),sessionSha256:digest(join(dir,'session.json')),
    evidence:join(dir,'session.json'),conclusion:'requires-review'};
}
