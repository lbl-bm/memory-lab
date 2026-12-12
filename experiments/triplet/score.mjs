import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { sha256 } from '../../src/heap-identity.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';

const dir = resolve(process.argv[2]), input = dirname(dir);
const read = path => JSON.parse(readFileSync(path));
const report = read(join(dir, 'measurements.json'));
const labels = readFileSync(join(input, 'labels.json'));
assert.equal(sha256(labels), report.seal.sha256);
const cases = JSON.parse(labels);
assert.equal(cases.length, report.runs.length);

// Evaluate only displayed paths, never an unreported member of a cluster.
// Keep endpoint and intermediate hits distinct. No object-name matching.
function score(paths, label) {
  const rank = pred => {
    const hits = paths.filter(pred).map(p => p.rank);
    return hits.length ? Math.min(...hits) : null;
  };
  const contains = (p, id) => p.ids.includes(id);
  const targets = label.positives.map(t => {
    const edge = p => {
      if (t.property) {
        const [h, key, v] = t.property;
        return p.links.some(([a, k, b]) => h === a && key === k && v === b);
      }
      const [holder, callback, receiver] = t.subscription;
      const i = p.ids.indexOf(holder), j = p.ids.indexOf(callback);
      return i >= 0 && j > i && p.ids.indexOf(receiver) > j;
    };
    return { receiver: t.receiver, direct: rank(p => p.id === t.receiver), onPath: rank(p => contains(p, t.receiver)),
      victim: t.victim ? rank(p => contains(p, t.victim)) : null, responsibilityChain: rank(edge) };
  });
  return { paths: paths.length, targets, controlDirect: label.shared.filter(id => paths.some(p => p.id === id)),
    controlOnPath: label.shared.filter(id => paths.some(p => contains(p, id))) };
}
function fromCLI(text) {
  const header = /------(\d+) clusters?------/.exec(text);
  if (!header) return null;
  const traces = text.split(/^--Similar leaks in this run: \d+--/m).slice(1);
  if (traces.length !== Number(header[1])) return null;
  return traces.map((s, i) => {
    const lines = s.split('\n').filter(line => /\) @\d+ \[/.test(line));
    const ids = lines.map(line => Number(/\) @(\d+) \[/.exec(line)[1]));
    assert.ok(ids.length > 0 && ids.every(Number.isSafeInteger));
    const links = lines.slice(1).map((s, k) => [ids[k], /^\s+--(.*?) \(\w+\)--->/.exec(s)?.[1] ?? null, ids[k + 1]]);
    return { rank: i + 1, id: ids.at(-1), ids, links };
  });
}
function route(id, edges, rank) {
  const links = edges?.map(([a,, k, b]) => [a, k, b]) ?? [];
  return { id, rank, ids: links.length ? [links[0][0], ...links.map(link => link[2])] : [id], links };
}
function indexAt(path) {
  const heap = JSON.parse(readFileSync(path));
  const graph = buildIncomingIndex(heap);
  return id => { try { graph.describeNode(id); return true; } catch (err) {
    if (err.code !== 'target-not-found') throw err;
    return false;
  } };
}

const results = [];
for (const { input: id, hashes, arms } of report.runs) {
  const label = cases.find(l => l.id === id), folder = join(dir, id);
  assert.deepEqual(label.heaps.map(h => h.sha256), hashes);
  const points = read(join(input, id, 'series.json')).points;
  const ids = [...label.positives.map(p => p.receiver), ...label.shared];
  const visibility = points.map((p, i) => {
    const path = join(input, id, p.path);
    assert.equal(sha256(readFileSync(path)), hashes[i]);
    const exists = indexAt(path);
    return ids.filter(exists);
  });
  const outcomes = {};
  let baseline;
  for (const [arm, metrics] of Object.entries(arms)) {
    const work = join(folder, arm), out = { ...metrics };
    outcomes[arm] = out;
    if (arm.startsWith('original')) {
      const status = read(join(work, 'stdout.txt'));
      assert.equal(status.status, 'failed');
      assert.match(status.error.message, /at least 3 completed back snapshots/);
      out.reason = status.error.message;
      out.state = 'unsupported';
      continue;
    }
    if (metrics.exit !== 0) { out.state = 'unknown'; continue; }
    const meta = arm.startsWith('meta');
    const raw = readFileSync(join(work, meta ? 'data/out/leaks.txt' : 'screen.json'));
    out.documentBytes = raw.length;
    out.documentSha256 = sha256(raw);
    if (meta) {
      const paths = fromCLI(raw.toString());
      const stderr = readFileSync(join(work, 'stderr.txt'), 'utf8');
      out.sampled = stderr.includes('Sampling trace');
      out.traceCountBeforeSampling = Number(/Number of Traces: (\d+)/.exec(stderr)?.[1]) || null;
      out.samplePercent = Number(/Sampling Ratio: ([.\d]+)%/.exec(stderr)?.[1]) || null;
      if (!paths) { out.state = 'unparsed'; continue; }
      out.state = 'completed';
      out.score = score(paths, label);
      out.representatives = paths.map(p => p.ids);
    } else {
      const screen = JSON.parse(raw);
      assert.deepEqual(screen.inputs, hashes);
      baseline ??= screen.groups;
      assert.deepEqual(screen.groups, baseline);
      out.totalFamilies = screen.totalFamilies;
      out.survivorCount = screen.survivorCount;
      if (!screen.ownership) {
        const paths = baseline.flatMap((g, i) => g.instances.map(r => route(r.nodeId, r.edges, i + 1)));
        out.score = score(paths, label);
        out.state = screen.limited ? 'limited' : 'completed';
        out.displayed = baseline.map(g => [g.name, g.count, g.instances.map(r => r.nodeId)]);
      } else {
        const owner = screen.ownership;
        if (arm === 'triplet-owner') assert.equal(owner.evidenceSha256, label.ledgerSha256);
        out.state = owner.status;
        out.counts = owner.counts;
        out.reason = owner.reason;
        out.first = owner.firstEvidence;
        out.findings = owner.findings;
        const paths = owner.findings.flatMap((g, i) => g.followup
          ? [route(g.followup.node, [[g.followup.holder, 'property', g.followup.key, g.followup.node]], i + 1)]
          : g.rows.map(r => route(r.followup.nodeId, r.followup.edges, i + 1)));
        out.score = score(paths, label);
        if (arm === 'triplet-withheld') assert.equal(owner.status, 'unknown');
      }
    }
  }
  results.push({ ...label, visibility, outcomes });
  console.log(id, label.kind, label.arm, Object.entries(outcomes).map(([a, o]) =>
    [a, o.state, o.score?.paths, o.score?.targets.map(t => [t.direct, t.onPath, t.responsibilityChain]), o.score?.controlDirect.length]));
}
writeFileSync(join(dir, 'results.json'), JSON.stringify({ node: report.node, seal: report.seal, results }, null, 2) + '\n', { flag: 'wx' });
