import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { decide, publicView } from './policy.mjs';
import { score } from './score.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const load = name => readFileSync(new URL(name, import.meta.url));
const json = name => JSON.parse(load(name));
const encoded = data => JSON.stringify(data) + '\n';

function checkPath(edges, start, end) {
  if (typeof edges === 'string') {
    assert.ok(['target-not-found', 'root-not-found', 'incomplete', 'no-path-under-policy'].includes(edges));
    return;
  }
  assert.ok(Array.isArray(edges));
  let id = start;
  for (const [from, type, name, to] of edges) {
    assert.equal(from, id);
    assert.notEqual(type, 'weak');
    assert.ok(!String(name).includes('pair in WeakMap'));
    id = to;
  }
  assert.equal(id, end);
}

function checkFact(f, rows) {
  const row = rows.find(r => r.token === f.token);
  assert.ok(row.active && !row.ambiguous);
  assert.equal(row.resource, f.resource);
  assert.equal(row.holder, f.holder);
  assert.equal(row.op, f.op);
  assert.equal(row.kind, f.kind);
  assert.deepEqual(row.frames, f.frames);
  assert.equal(f.group, f.frames.length ? digest(JSON.stringify([f.kind, f.op, f.frames])).slice(0, 24) : null);
  checkPath(f.chain, f.holder, f.receiver);
  assert.equal(f.chain.filter(e => JSON.stringify(e) === JSON.stringify(f.cut)).length, 1);
  if (f.result === 'alternate-without-pairs') {
    checkPath(f.alternative, 1, f.receiver);
    assert.ok(!f.alternative.some(e => JSON.stringify(e) === JSON.stringify(f.cut)));
  }
}

export function verify(record, paths, supplementary) {
  assert.equal(record.plan, digest(load('PLAN.md')));
  assert.equal(record.policy, digest(load('policy.mjs')));
  if (supplementary) assert.equal(record.supplement, digest(load('FALSIFICATION.md')));
  const kinds = ['document', 'slot', ...supplementary ? [] : ['provider'], 'export-first', 'cut-first'];
  const order = kinds.flatMap(k => [k + '-before', k + '-fixed']);
  assert.deepEqual(record.trials.map(t => t.kind + '-' + t.arm), order);
  assert.deepEqual(Object.keys(paths), order);
  const heaps = new Set();
  let probes = 0, challenges = 0;
  for (const t of record.trials) {
    const phases = ['O', 'S', 'L', ...supplementary ? ['N'] : [], ...t.kind.endsWith('-first') ? ['X'] : []];
    const evidence = paths[t.kind + '-' + t.arm];
    assert.deepEqual(Object.keys(t.stages), phases);
    assert.deepEqual(Object.keys(t.oracle.phases), phases);
    assert.deepEqual(Object.keys(evidence), phases.slice(1));
    const history = {};
    for (const phase of phases) {
      const s = t.stages[phase], o = t.oracle.phases[phase];
      assert.equal(s.phase, phase);
      assert.equal(digest(encoded(s)), t.seals[phase]);
      assert.ok(s.bytes > 0 && /^[a-f0-9]{64}$/.test(s.sha256));
      assert.ok(!heaps.has(s.sha256));
      heaps.add(s.sha256);
      for (const r of s.rows) {
        assert.ok(!('scope' in r || 'release' in r));
        assert.equal(r.active, o.ledger.find(v => v.token === r.token).active);
      }
      for (const f of s.facts) checkFact(f, s.rows);
      history[phase] = publicView(s.facts);
      assert.deepEqual(decide(history), s.decision);
      const { O, ...dropped } = history;
      assert.deepEqual(decide(dropped), { pairs: [], probe: [], retained: [] });
      const challenge = t.kind === 'cut-first' && phase === 'L' && s.decision.retained.length === 1
        ? s.decision.retained : [];
      assert.deepEqual(s.challenge, challenge);
      assert.deepEqual(s.order, [...s.decision.probe, ...challenge]);
      assert.deepEqual(o.steps.map(x => x.token), s.order);
      probes += s.decision.probe.length;
      challenges += challenge.length;
      if (phase === 'O') continue;
      const scopes = phase === 'S' ? ['a'] : ['a', 'b'];
      assert.deepEqual(Object.keys(evidence[phase]), scopes);
      for (const scope of scopes) {
        const { receiver, victim } = t.oracle.subjects[scope], e = evidence[phase][scope];
        checkPath(e.root, 1, receiver);
        checkPath(e.downstream, receiver, victim);
        checkPath(e.victim, 1, victim);
        if (Array.isArray(e.root)) assert.ok(o.before[scope].receiver);
        if (Array.isArray(e.victim)) assert.ok(o.before[scope].victim);
      }
    }
  }
  const result = score(record);
  return { heaps: heaps.size, probes, challenges, result };
}

export function verifySaved(prefix = '') {
  const checksums = json('sha256.json');
  const read = file => {
    const name = prefix + file;
    assert.equal(digest(load(name)), checksums[name]);
    return json(name);
  };
  const { heaps, probes, challenges, result } = verify(read('results.json'), read('paths.json'), !!prefix);
  assert.deepEqual(result, read('summary.json'));
  return { heaps, probes, challenges, functionsPassed: result.healthy, admitted: result.interventions.filter(i => i.admitted).length };
}
if (import.meta.main) {
  console.log('Primary and export controls', verifySaved());
  console.log('Separate navigation falsification', verifySaved('next-'));
}
