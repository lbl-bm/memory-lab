import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, publicView, manualPolicy, deadline } from '../experiments/ablation/policy.mjs';
import { score } from '../experiments/ablation/score.mjs';
import { verifySaved, verify } from '../experiments/ablation/verify.mjs';
import results from '../experiments/ablation/results.json' with { type: 'json' };
import paths from '../experiments/ablation/paths.json' with { type: 'json' };

const live = token => ({ token, group: 'same', holder: 7, receiver: token + 10, resource: token + 20,
  result: 'alternate-without-pairs' });
const cut = token => ({ ...live(token), result: 'disconnected' });
const O = [live(1), live(2)], S = [cut(1), live(2)];
const empty = { pairs: [], probe: [], retained: [] };

test('two live identities, then only one is individually disconnectable', () => {
  assert.deepEqual(decide({ O, S }), { pairs: [[1, 2]], probe: [1], retained: [] });
  assert.deepEqual(decide({ O, S, L: [live(2)] }), { pairs: [[1, 2]], probe: [], retained: [2] });
  assert.deepEqual(decide({ O, S, L: [live(2)], X: [cut(2)] }), { pairs: [[1, 2]], probe: [2], retained: [] });
  assert.deepEqual(decide({ O, S, L: [] }).probe, []);
});

test('missing O, uncertain result, changed identity or ambiguous peer leads to abstention', () => {
  assert.deepEqual(decide({ S }), empty);
  assert.deepEqual(decide({ O, S: [cut(1), cut(2)] }), empty);
  assert.deepEqual(decide({ O, S: [cut(1), { ...live(2), result: 'unknown' }] }), empty);
  assert.deepEqual(decide({ O: [...O, live(3)], S: [...S, live(3)] }), empty);
  for (const [key, value] of Object.entries({ group: null, holder: 8, receiver: 2, resource: 3, token: 8 })) {
    assert.deepEqual(decide({ O, S: [{ ...cut(1), [key]: value }, live(2)] }), empty);
    assert.deepEqual(decide({ O, S, L: [{ ...cut(2), [key]: value }] }).probe, []);
  }
});

test('manual deadlines change alerts, action projection never receives a deadline or owner', () => {
  const ledger = [{ token: 1, scope: 'a' }, { token: 2, scope: 'b' }, { token: 3, scope: 'history' }];
  const rows = [cut(1), live(2), live(3)];
  for (const [name, expected] of Object.entries({ full: [1], partial: [], inverted: [2, 3], none: [] })) {
    const tags = manualPolicy(ledger, name);
    assert.deepEqual(deadline(rows, tags, 'S'), expected);
    assert.deepEqual(publicView(rows.map((r, i) => ({ ...r, ...ledger[i], deadline: tags[r.token],
      frames: ['unseen'], victim: i, release: 'private' }))), rows);
  }
  assert.deepEqual(deadline(rows, manualPolicy(ledger, 'partial'), 'L'), [2]);
});

test('recorded misses, premature alarms and exact observed releases remain in the score', () => {
  const out = score(results);
  assert.deepEqual(out.primary.map(a => [a.method, a.hits, a.falsePositives, a.missed.length]), [
    ['full', 6, 0, 0], ['partial', 3, 0, 3], ['inverted', 0, 16, 6],
    ['none', 0, 0, 6], ['paired', 2, 0, 4], ['no-opening', 0, 0, 6]
  ]);
  assert.equal(out.primary[2].everCorrect, 3);
  assert.deepEqual(out.interventions.filter(x => x.admitted).map(x => x.kind), ['slot']);
  assert.ok(out.interventions.find(i => i.kind === 'document').reclaimed);
  assert.equal(out.interventions.find(i => i.challenge).reclaimed, false);
  assert.equal(out.vetoes.length, 0);
});

test('a veto or lost peer cannot confirm a predicted edge or erase the raw recommendation', () => {
  for (const change of [
    t => { t.oracle.phases.S.steps[0].veto = 'guard'; },
    t => { t.oracle.phases.S.after.b.victim = false; },
    t => { t.oracle.phases.S.sham.a.receiver = false; }
  ]) {
    const modified = structuredClone(results);
    change(modified.trials.find(t => t.kind === 'slot' && t.arm === 'before'));
    const out = score(modified);
    assert.equal(out.interventions.some(i => i.admitted), false);
    assert.equal(out.primary.find(a => a.method === 'paired').candidates, 2);
  }
});

test('offline verification replays all sealed decisions, including negative evidence', () => {
  const expected = { probes: 4, challenges: 1, functionsPassed: true, admitted: 1 };
  assert.deepEqual(verifySaved(), { ...expected, heaps: 34 });
  assert.deepEqual(verifySaved('next-'), { ...expected, heaps: 36 });
  const tampered = structuredClone(results);
  tampered.trials[0].stages.S.order.push(1);
  assert.throws(() => verify(tampered, paths, false), assert.AssertionError);
});
