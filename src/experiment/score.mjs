import assert from 'node:assert/strict';
import { join } from 'node:path';
import { buildIncomingIndex } from '../incoming-index.mjs';
import { checkCapture, reopen } from './capture.mjs';
import { review } from './tools.mjs';
import { checkRaw, file, hash, read, seal, unseal } from './io.mjs';

// The only reader of the answer key. Count literal Set membership under
// the named fixture owner, independently of the tools' group selection.
export function measure(heap, oracle) {
  const graph = buildIncomingIndex(heap);
  const { node_fields: fields, node_types: types } = heap.snapshot.meta;
  const objects = [];
  for (let at = 0; at < heap.nodes.length; at += fields.length) {
    const name = heap.strings[heap.nodes[at + fields.indexOf('name')]];
    if (![oracle.family, oracle.owner, 'Set'].includes(name)) continue;
    const type = fields.indexOf('type');
    if (types[type][heap.nodes[at + type]] === 'object') objects.push({ name, id: heap.nodes[at + fields.indexOf('id')] });
  }
  const owners = objects.filter(r => r.name === oracle.owner);
  const incoming = id => [...graph.incomingEdges(id)];
  const holders = objects.filter(r => r.name === 'Set' && incoming(r.id).some(e =>
    e.type === 'property' && e.nameOrIndex === oracle.property && e.source.id === owners[0]?.id));
  if (owners.length !== 1 || holders.length !== 1) return { status: 'abstain', count: null, ids: null };
  const frames = objects.filter(o => o.name === oracle.family);
  const ids = frames.filter(r => incoming(r.id).some(e => e.type === 'internal' && /^\d+$/.test(e.nameOrIndex) &&
    incoming(e.source.id).some(t => t.type === 'internal' && t.nameOrIndex === 'table' && t.source.id === holders[0].id)))
    .map(r => r.id).sort((a, b) => a - b);
  return { status: 'measured', owner: owners[0].id, set: holders[0].id, ids, count: ids.length, familyCount: frames.length };
}

function summarize(root, capture, measurements) {
  const { analysis, reports } = review(root, capture);
  const key = file('experiments/controlled/oracle.json');
  assert.equal(hash(key), capture.oracleHash, 'Answer key changed');
  const oracle = read(key);
  assert.equal(oracle.scenario, capture.manifest.scenario.id);
  assert.equal(oracle.version, capture.manifest.scenario.version);
  assert.equal(measurements.length, capture.trials.length);
  const trials = capture.trials.map(({ report, job }, i) => {
    const { build, input, load } = job.config;
    const rule = oracle.expectation[build.revision + '/' + input.sample];
    assert.ok(['none', 'per-invocation'].includes(rule));
    const rows = measurements[i];
    assert.equal(rows.length, report.artifacts.length);
    const points = rows.map((r, j) => {
      const { phase, cycle, sha256 } = report.artifacts[j];
      assert.equal(r.sha256, sha256);
      if (r.status === 'measured') assert.equal(r.ids.length, r.count);
      else assert.equal(r.count, null);
      const expected = phase === 'target' ? (input.sample === 'export' ? load.concurrency : 0) :
        rule === 'per-invocation' ? cycle * load.callsPerCycle : 0;
      return { phase, cycle, expected, observed: r.count, matches: r.count === null ? null : expected === r.count };
    });
    const arms = analysis.analyses[i], findings = {};
    for (const [name, arm] of Object.entries(arms)) {
      const data = reports[report.runId + '/' + name];
      const checkpoint = name === 'native'
        ? points.findLastIndex(p => p.phase === 'final' || p.phase === 'back')
        : points.findIndex(p => p.phase === arm.inputs.at(-1).phase);
      const ids = rows[checkpoint]?.ids;
      // Meta clusters and Memory Lab's sampled instances have different
      // representations. No conversion of unmeasured coverage into a miss.
      const sampled = data?.result.groups?.flatMap(g => g.instances.map(x => x.nodeId));
      const overlap = ids?.length && sampled?.length ? ids.filter(id => sampled.includes(id)).length : null;
      findings[name] = { status: arm.status, completion: arm.completion, outputCount: arm.count,
        units: name === 'meta' ? 'clusters' : 'displayed-groups',
        sampledIdentityOverlap: overlap, at: data ? points[checkpoint].phase : null, cause: null };
    }
    const matched = points.every(p => p.matches === true);
    return { runId: report.runId, arm: job.arm, repeat: job.repeat, rule, points, matched, findings,
      triplet: ['meta', 'memory'].every(k => ['completed', 'abstain', 'incomplete'].includes(arms[k].status))
        ? 'verified-same-input' : 'unavailable' };
  });
  const failed = analysis.analyses.some(arms => Object.values(arms).some(a => a.status === 'failed'));
  return { schemaVersion: '1.0.0', status: failed || trials.some(t => !t.matched) ? 'failed' :
    trials.some(t => t.triplet === 'unavailable') ? 'unsupported' : 'completed',
    analysisHash: hash(join(root, 'analysis.json')), oracleHash: capture.oracleHash, trials,
    scope: 'synthetic-node-only', comparativeVerdict: null, measurements };
}

export function score(root) {
  const capture = reopen(root);
  review(root, capture);
  const path = file('experiments/controlled/oracle.json');
  assert.equal(hash(path), capture.oracleHash);
  const oracle = read(path);
  const measurements = capture.trials.map(t => {
    const folder = checkRaw(root, t);
    return t.report.artifacts.map(a => ({ sha256: a.sha256, ...measure(read(join(folder, a.path)), oracle) }));
  });
  reopen(root);
  const summary = summarize(root, capture, measurements);
  seal(root, 'score', summary);
  return summary;
}

export function verify(root) {
  const capture = unseal(root, 'capture');
  checkCapture(capture);
  const summary = unseal(root, 'score');
  assert.deepEqual(summary, summarize(root, capture, summary.measurements));
  return summary;
}
