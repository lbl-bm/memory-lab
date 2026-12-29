import assert from 'node:assert/strict';
import { join, relative } from 'node:path';
import { directory, read, digest, save } from '../../../../toolbox/lib.mjs';
import { prepare, project, runSession } from '../../../../toolbox/run.mjs';
import { verifySession, compare, summary } from '../../../../toolbox/review.mjs';
import { runLocal } from '../../../../experiments/holdout-225/run.mjs';

const home = import.meta.dirname;
const dir = directory(join(home, 'preflight'), 'matrix-');
const budget = read(join(home, '../../../../experiments/refutation/budget.json'));
assert.equal(process.versions.node, budget.node);
const receipt = file => ({ file: relative(home, file).replaceAll('\\', '/'), sha256: digest(file) });
const declarations = {
  opened: ['desks', '@values'], where: { id: 'proof' },
  peer: ['desks', '@values'], peerWhere: { id: 'press' },
  paths: [
    ['timeline', 'books', '@get:press', 'past', '@items', 'changes', '@values', 'end', 'axis', 'view', 'board'],
    ['guides', 'channels', '@values', 'index', 'lines', '@values', '@set', 'frame', 'view', 'board'],
    ['guides', 'channels', '@values', 'members', '@values'],
    ['shortcuts', 'routes', '@values', 'board'],
    ['desks', '@values']
  ]
};
const matrix = { old:[1,1], coordinates:[0,1], membership:[1,0], fixed:[0,0] };
const rows = {}, preflight = {};
console.log(dir);
for (const side of Object.keys(matrix)) {
  const p = await prepare(project(join(home, side + '.json')), false);
  const { dir: d, report } = await runSession(p, 'baseline', dir, budget.chrome);
  console.log(side, report.status, report.stage, report.error, report.pageErrors, report.consoleErrors, report.elapsedMs);
  const r = rows[side] = verifySession(d);
  const { retained, peerAlive, peerBehavior, reopen } = summary(r);
  console.log(side, { retained, peerAlive, peerBehavior, reopen });
  assert.equal(retained, side === 'fixed' ? 0 : 3);
  preflight[side] = {
    ...receipt(join(d, 'session.json')), script: r.project.scriptHash, ms: r.elapsedMs,
    retained, peerAlive, peerBehavior, reopen
  };
}
for (const positive of ['old', 'coordinates', 'membership']) {
  assert.deepEqual(compare(rows[positive], rows.fixed).reasons, []);
}
assert.equal(new Set(Object.values(rows).map(r => r.project.scriptHash)).size, 4);
for (const [side, expected] of Object.entries(matrix)) {
  const parent = directory(dir, side + '-');
  const config = join(home, side === 'old' ? '../public/project.json' : side + '.ui.json');
  const { receipt: evidence, r } = await runLocal({
    config, parent, kind: 'check', chrome: budget.chrome, spec: declarations
  });
  assert.ok(evidence.ok && evidence.strict, JSON.stringify(evidence));
  assert.equal(rows[side].project.scriptHash, r.project.scriptHash);
  assert.equal(summary(r).retained, preflight[side].retained);
  assert.equal(evidence.operation.length, 4);
  assert.ok(evidence.operation.every(x => x.before === 1 && x.newInScope === 1 &&
    x.matched === 1 && x.after === 1 && x.exit === 'left-scope'));
  const counts = [];
  for (const [i, check] of evidence.checks.entries()) {
    assert.equal(check.problem, null);
    const status = side === 'fixed' ? 'collected' : expected[i] ? 'identity-match' : 'not-in-path';
    const retired = check.states.filter(x => x.role === 'retired').map(x => x.status);
    const peer = check.states.find(x => x.role === 'companion').status;
    console.log(side, check.id, retired, peer);
    assert.deepEqual(retired, [status, status, status]);
    assert.equal(peer, 'identity-match');
    counts.push(retired.filter(x => x === 'identity-match').length);
  }
  assert.deepEqual(counts, [...expected, 0, 0, 0].map(x => 3*x));
  preflight[side].check = {
    ...receipt(join(parent, 'outcome.json')), session: evidence.sha, matches: counts,
    peerAll: true, exited: 3, ms: evidence.elapsedMs
  };
}
save(join(dir, 'admitted.json'), {
  selection: digest(join(home, 'selection.json')), chrome: budget.chrome, preflight, declarations
});
console.log('Verified four versions, two independent paths.', join(dir, 'admitted.json'));
