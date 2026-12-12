// Offline check. Reads only the committed calibration outputs and code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const load = file => readFileSync(new URL(file, import.meta.url));
const read = file => JSON.parse(load(file));
const hash = data => createHash('sha256').update(data).digest('hex');
const files = JSON.parse(gunzipSync(load('evidence.json.gz'), { maxOutputLength: 16 * 1024 ** 2 }));
const parse = key => JSON.parse(files[key]);
const docs = [read('results.json'), read('../provider-transfer/results.json')];
function routes(raw) {
  const paths = raw.split(/^--Similar leaks in this run: \d+--/m).slice(1).map(s =>
    [...s.matchAll(/\) @(\d+) \[/g)].map(m => Number(m[1])));
  assert.equal(paths.length, Number(/------(\d+) clusters?------/.exec(raw)?.[1]));
  return paths;
}
function checkDocument(item, raw) {
  assert.equal(hash(raw), item.documentSha256);
  assert.equal(Buffer.byteLength(raw), item.documentBytes);
}
// Re-check scored chains against exact consecutive edge sequences. The first
// scorer recorded ordered waypoint IDs. This additional audit uses the edge
// names in the original documents, never the candidate ranking inputs.
function auditChains(row, arm, paths) {
  for (const match of arm.score.targets) {
    const t = row.positives.find(p => p.receiver === match.receiver);
    const hits = paths.filter(p => {
      if (t.property) {
        const [a, name, b] = t.property;
        return p.ids.some((id, j) => id === a && p.keys[j] === name && p.ids[j + 1] === b);
      }
      const [a, fn, receiver] = t.subscription;
      const j = p.ids.indexOf(a);
      if (j < 0 || p.ids[j + 2] !== fn || p.ids[j + 4] !== receiver) return false;
      const [first, second, third, fourth] = p.keys.slice(j, j + 4);
      const prefix = row.kind === 'provider' ? first === 'callback' && second === 'objectReference' :
        first === 'table' && /^\d+$/.test(second);
      return prefix && third === 'context' && fourth === 'this';
    });
    assert.equal(hits.length ? Math.min(...hits.map(p => p.rank)) : null, match.responsibilityChain);
  }
}
const counts = [];
for (const [i, doc] of docs.entries()) {
  assert.equal(hash(load('PLAN.md')), doc.seal.plan);
  const labels = files[i + '/labels.json'];
  assert.equal(hash(labels), doc.seal.sha256);
  for (const row of doc.results) {
    const { visibility, outcomes: o, ...frozen } = row;
    assert.deepEqual(frozen, JSON.parse(labels).find(l => l.id === row.id));
    const key = i + '/' + row.id + '/';
    const hashes = row.heaps.map(h => h.sha256);
    assert.equal(new Set(hashes).size, 3);
    assert.deepEqual(parse(key + 'owners.json').checkpoints.map(p => p.sha256), hashes);
    assert.equal(hash(files[key + 'owners.json']), row.ledgerSha256);
    assert.ok(row.positives.every(t => !visibility[0].includes(t.receiver) &&
      visibility[1].includes(t.receiver) && visibility[2].includes(t.receiver)));
    for (const [name, arm] of Object.entries(o)) {
      assert.ok(arm.hashedBeforeAndAfter);
      assert.equal(arm.rawBytes, row.heaps.reduce((n, h) => n + h.bytes, 0));
      assert.equal(arm.stdout + arm.stderr + arm.fileBytes, arm.totalOutput);
      if (name.startsWith('original')) {
        assert.equal(arm.state, 'unsupported');
        assert.equal(arm.reason, parse(key + name + '.json').error.message);
        assert.ok(arm.exit !== 0);
        continue;
      }
      assert.equal(arm.exit, 0);
      const meta = name.startsWith('meta'), raw = files[key + name + (meta ? '.txt' : '.json')];
      checkDocument(arm, raw);
      if (meta) {
        assert.deepEqual(routes(raw), arm.representatives);
        const traces = raw.split(/^--Similar leaks in this run: \d+--/m).slice(1);
        auditChains(row, arm, traces.map((text, n) => ({ rank: n + 1, ids: arm.representatives[n],
          keys: [...text.matchAll(/^\s+--(.*?) \(\w+\)--->/gm)].map(m => m[1]) })));
        assert.equal(arm.score.paths, arm.representatives.length);
        for (const t of arm.score.targets) {
          assert.equal(arm.representatives.findIndex(p => p.at(-1) === t.receiver) + 1 || null, t.direct);
          assert.equal(arm.representatives.findIndex(p => p.includes(t.receiver)) + 1 || null, t.onPath);
        }
      } else {
        const result = JSON.parse(raw);
        assert.deepEqual(result.inputs, hashes);
        assert.deepEqual(result.groups, parse(key + 'triplet.json').groups);
        if (name === 'triplet') {
          auditChains(row, arm, result.groups.flatMap((g, n) => g.instances.map(r => ({
            rank: n + 1, ids: [...(r.edges ?? []).map(e => e[0]), r.nodeId],
            keys: (r.edges ?? []).map(e => e[2]) }))));
        }
        if (name === 'triplet-owner') {
          assert.equal(result.ownership.evidenceSha256, row.ledgerSha256);
          assert.deepEqual(result.ownership.findings, arm.findings);
        }
      }
    }
    assert.equal(o['triplet-withheld'].state, 'unknown');
    assert.equal(o['triplet-owner'].score.controlDirect.length, 0);
    counts.push([row.kind, row.mode, row.arm, o.meta.score.paths, o['meta-all-js'].score.paths,
      o['triplet-owner'].score.targets.filter(t => t.direct).length, row.positives.length]);
  }
}
const extra = read('filters.json');
assert.equal(hash(load('ledger-filter.cjs')), extra.filterSha256);
assert.equal(extra.records.length, 12);
for (const r of extra.records) {
  const sample = docs[r.run].results.find(s => s.id === r.input);
  assert.equal(sample.mode, 'mounted');
  assert.deepEqual(sample.heaps.map(h => h.sha256), r.hashes);
  const ledger = r.run + '/' + r.input + (r.run === 1 ? '/events.json' : '/owners.json');
  assert.equal(hash(files[ledger]), r.ledgerHash);
  const file = r.run + '-' + r.input + '-' + r.policy;
  checkDocument(r, files[file + '.txt']);
  assert.deepEqual(parse(file + '.json').accepted, r.accepted);
  assert.deepEqual(routes(files[file + '.txt']), r.paths);
  assert.deepEqual(r.score.accepted, sample.positives.map(t => t.receiver).filter(id => r.accepted.includes(id)));
  assert.deepEqual(r.score.controlAccepted, sample.shared.filter(id => r.accepted.includes(id)));
}
const transfer = '../provider-transfer/';
const replay = read(transfer + 'replay.json');
const seal = read(transfer + 'prediction-seal.json');
assert.equal(hash(load(transfer + 'prediction.json')), seal.prediction);
for (const [file, h] of Object.entries(seal.code)) assert.equal(hash(load(transfer + file)), h);
const before = read(transfer + 'before.json'), after = read(transfer + 'after.json');
assert.deepEqual(seal, before.mark);
assert.deepEqual(before.prediction, read(transfer + 'prediction.json'));
for (const [i, profile] of [before, after].entries()) {
  const sample = docs[1].results[i];
  const key = '1/' + sample.id + '/';
  assert.deepEqual(replay[i].hashes, [...profile.mark.heaps, hash(files[key + 'events.json']), hash(files[key + 'series.json'])]);
  assert.equal(replay[i].sha256, profile.mark.prediction);
  assert.equal(replay[i].stdout, Buffer.byteLength(JSON.stringify(profile.prediction, null, 2) + '\n'));
  assert.deepEqual(sample.heaps.map(h => h.sha256), profile.mark.heaps);
  assert.deepEqual(profile.mark.code, seal.code);
  assert.equal(hash(JSON.stringify(profile.natural, null, 2) + '\n'), profile.mark.labels);
  assert.equal(hash(JSON.stringify(profile.prediction, null, 2) + '\n'), profile.mark.prediction);
  assert.equal(profile.natural.attempts + profile.bare.attempts + profile.intervention.attempts, 0);
  assert.deepEqual(profile.natural.current.map(r => r.alive), profile.bare.current.map(r => r.alive));
  assert.deepEqual(profile.intervention.sham, profile.natural.current);
  assert.equal(profile.prediction.withheld, 0);
  assert.deepEqual(profile.intervention.checks, [0, 1, 2, 3, 4, 5]);
  const predicted = profile.prediction.groups.flat();
  assert.deepEqual(predicted.map(r => r.receiver), profile.prediction.stripped);
  assert.ok(predicted.every(r => r.receiver !== profile.natural.liveId));
  const removed = new Set();
  for (const step of profile.intervention.steps) {
    const item = predicted.find(r => r.registration === step.id);
    removed.add(item.receiver);
    for (const row of step.current) assert.equal(!row.alive, removed.has(row.id));
  }
}
assert.equal(before.prediction.groups[0].length, 2);
assert.equal(before.prediction.groups[0][0].site.line, 280);
assert.equal(after.prediction.status, 'abstain');
assert.equal(after.events.entries.filter(r => r.releasedAt?.line === 322).length, 3);
assert.ok(after.natural.current.every(r => !r.alive));
console.log('Verified', Object.keys(files).length, 'documents,', counts.length, 'triplets and', extra.records.length, 'custom-filter runs.');
console.log('The unpatched provider prediction matches the frozen digest and targeted removals. Quasi-blind only.');
