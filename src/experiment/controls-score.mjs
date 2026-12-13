import assert from 'node:assert/strict';
import { join } from 'node:path';
import { censusObjects } from '../snapshot-growth.mjs';
import { buildIncomingIndex } from '../incoming-index.mjs';
import { searchReversePaths } from '../reverse-paths.mjs';
import { checkRaw, hash, read } from './io.mjs';
import { digest } from './protocol.mjs';
import { plan, checkTrial, binding, checkTools, projectEvents, fixture } from './controls-protocol.mjs';

export function measureTriplet(root, t, family) {
  if (!t.job.capture) return null;
  const folder = checkRaw(root, t);
  return t.report.artifacts.map(a => {
    const heap = read(join(folder, a.path));
    const group = censusObjects(heap).get(JSON.stringify(['object', family]));
    const ids = group?.exampleNodeIds ?? [];
    assert.equal(ids.length, group?.count ?? 0, 'Census ID sample was truncated');
    const graph = buildIncomingIndex(heap);
    const paths = ids.map(id => {
      const path = searchReversePaths(graph, id, { rootIds: [1], edgePolicy: 'exclude-weak' }).path;
      return path?.edges.map(e => [e.source.id, e.type, e.nameOrIndex, e.target.id]) ?? null;
    });
    return { phase: a.phase, sha256: a.sha256, ids, paths };
  });
}

export function checkProof(t, proof, tools) {
  if (!t.job.capture) { assert.equal(proof, null); return null; }
  const [b, target, f] = proof;
  assert.deepEqual(proof.map(x => [x.phase, x.sha256]), t.report.artifacts.map(a => [a.phase, a.sha256]));
  for (const p of proof) {
    assert.equal(p.paths.length, p.ids.length);
    for (const [i, edges] of p.paths.entries()) {
      let at = 1;
      for (const [from, type, , to] of edges) {
        assert.equal(from, at);
        assert.notEqual(type, 'weak');
        at = to;
      }
      assert.equal(at, p.ids[i]);
    }
  }
  assert.equal(b.ids.length, t.job.config.born === 'before' ? 1 : 0);
  assert.equal(target.ids.length, 1);
  const [first] = target.ids;
  if (b.ids.length) assert.equal(b.ids[0], first);
  const alive = t.observed.rows.at(-1).settled;
  assert.equal(f.ids.length, alive.filter(Boolean).length);
  assert.equal(f.ids.includes(first), alive[0]);
  const groups = tools.memory.data?.result.groups;
  return { first, atBaseline: b.ids.includes(first), atFollowup: f.ids.includes(first),
    sampled: groups ? groups.some(g => g.instances.some(r => r.nodeId === first)) : null,
    eligibleAsNew: !b.ids.includes(first) && f.ids.includes(first) };
}

export function scoreControls(c, outputs, proofs) {
  const { base, jobs } = plan(c.manifest);
  assert.deepEqual(c.base, base);
  const key = fixture('oracle.json');
  assert.equal(hash(key), c.oracleHash);
  const expected = read(key).arms;
  assert.equal(c.trials.length, jobs.length);
  assert.equal(outputs.length, jobs.length);
  assert.equal(proofs.length, jobs.length);
  assert.equal(digest(c.contract), c.contractHash);
  assert.equal(c.contractHash, digest(read(fixture('contract.json'))));
  const rows = [], traces = new Map();
  const ids = new Set();
  let complete = true;
  for (const [i, t] of c.trials.entries()) {
    const job = jobs[i], arms = outputs[i];
    checkTrial(t, job, base);
    assert.equal(t.observed.v8, c.sources.v8);
    assert.ok(!ids.has(t.report.runId)); ids.add(t.report.runId);
    const bound = binding(t, c.manifest, c.contract, c.code);
    assert.deepEqual(t.binding, bound);
    const context = { raw: bound.raw, source: bound.source };
    checkTools(t, base, arms, context);
    const baseline = checkProof(t, proofs[i], arms);
    if (arms && Object.values(arms).some(r => r.status === 'failed' || r.status === 'unsupported')) complete = false;
    const result = t.observed.rows.map(r => {
      const { events } = t.observed;
      const sibling = r.during && r.afterClose && r.afterDeadline && r.afterSettle;
      const residual = r.settled.filter(Boolean).length;
      const outcome = !sibling ? 'sibling-broken' : r.settled.at(-1) ? 'retained' : 'released';
      const trend = expected[job.name] === 'retained' ? r.settled.length : 0;
      const waiting = r.status === 'timeout';
      const runtime = projectEvents(events, r.prefix);
      const manual = projectEvents(events, r.prefix, c.contract);
      const beforeCompletion = projectEvents(events, r.waitPrefix, c.contract);
      const matched = outcome === expected[job.name] && residual === trend &&
        (!waiting || r.afterWait.at(-1)) && (!manual || manual.overdue === trend);
      const row = { cycle: r.cycle, sibling, outcome, residual, matched,
        atWait: waiting ? 'unknown' : outcome, waitAlive: r.afterWait.at(-1),
        runtimeActive: runtime?.active ?? null, atWaitOverdue: beforeCompletion?.overdue ?? null,
        settledOverdue: manual?.overdue ?? null };
      return row;
    });
    rows.push({ name: job.name, repeat: job.repeat, runId: t.report.runId, baseline,
      heapBytes: job.capture ? t.report.artifacts.reduce((sum, a) => sum + a.bytes, 0) : null,
      rawTools: arms ? Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, v.status])) : null,
      evidence: { rawActions: bound.raw,
        runtime: bound.runtime && digest([bound.raw, bound.runtime]),
        manual: bound.runtime && digest([bound.raw, bound.runtime, bound.manual]) },
      semanticTools: { meta: 'unsupported', memory: 'unsupported' }, result });
    traces.set(job.name + job.repeat, t.observed.rows.map(r => [r.response, r.closed, r.afterWait,
      r.settled, r.during, r.afterClose, r.afterDeadline, r.afterSettle]));
  }
  for (let i = 0; i < base.load.repetitions; i++)
    assert.deepEqual(traces.get('reference' + i), traces.get('noProbe' + i), 'Logging changed measured behavior');
  return { status: complete && rows.every(r => r.result.every(s => s.matched)) ? 'completed' : 'failed',
    hash: digest(c), toolsHash: digest(outputs), proofsHash: digest(proofs), rows, comparativeVerdict: null };
}
