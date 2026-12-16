// Offline admission checks on a future collector's log. No browser, site,
// handler or scenario is started. A log cannot establish independent custody.
import assert from 'node:assert/strict';
import { intake } from './protocol.mjs';

const hash = h=>assert.match(h,/^[a-f0-9]{64}$/);
export function preflight(log) {
  const spec = intake.cases.find(r=>r.id===log.caseId);
  assert.ok(spec,'Unknown intake ID');
  const {cycles,settle} = intake.browser;
  assert.equal(log.driver,'browser-ui');
  assert.equal(log.network,'loopback-only');
  assert.ok(log.requests.length>0);
  for (const url of log.requests) {
    const u = new URL(url);
    assert.ok(['http:','https:','ws:','wss:'].includes(u.protocol));
    assert.ok(['127.0.0.1','[::1]'].includes(u.hostname) && !u.username && !u.password);
  }
  for (const field of ['build','lock','source','browser','actions','probeOffBehavior']) hash(log[field]);
  if (log.sourceMaps!==null) hash(log.sourceMaps);
  assert.equal(log.probeOnBehavior,log.probeOffBehavior);
  const sequence = [['baseline',0],...Array.from({length:cycles},(_,i)=>[['action',i+1],['return',i+1]]).flat(),
    ['followup',cycles]];
  assert.deepEqual(log.events.map(e=>[e.phase,e.cycle]),sequence);
  const home = log.events[0];
  hash(home.state);
  assert.ok(home.epoch && home.renderer);
  const files = new Set();
  for (const e of log.events) {
    assert.equal(e.epoch,home.epoch);
    assert.equal(e.renderer,home.renderer);
    hash(e.state);
    if (e.phase==='action') {
      assert.notEqual(e.state,home.state);
      assert.ok(e.input && e.locator);
    } else assert.equal(e.state,home.state,'A state was not restored');
    if (e.phase==='return') assert.ok(e.input && e.locator);
    if (e.phase==='return' || e.phase==='followup') {
      if (e.completion!=='completed' || e.elapsedMs>=settle.timeoutMs)
        return {status:'unknown',reason:'pending-or-timeout',eligible:false};
      assert.ok(Number.isFinite(e.elapsedMs) && e.elapsedMs>=0);
      assert.equal(e.siblingResponsive,true);
    }
    if (e.phase!=='action' || e.cycle===cycles) {
      hash(e.heap);
      assert.ok(!files.has(e.heap));
      files.add(e.heap);
      assert.equal(e.gc,settle.gc);
      assert.equal(e.waitMs,e.phase==='followup'?settle.followupMs:settle.afterCompletionMs);
    }
  }
  if (spec.baseline==='active-before-invalidation' && !log.baselineWitness)
    return {status:'unknown',reason:'no-preexisting-identity',eligible:false};
  if (spec.baseline==='active-before-invalidation') hash(log.baselineWitness);
  return {status:'awaiting-independent-review',eligible:false,heaps:files.size};
}
