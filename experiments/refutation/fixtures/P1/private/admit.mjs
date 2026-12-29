import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {project, prepare, runSession} from '../../../../toolbox/run.mjs';
import {verifySession, compare} from '../../../../toolbox/review.mjs';
import {directory, read, digest, save} from '../../../../toolbox/lib.mjs';

const base = import.meta.dirname;
const dir = directory(join(base, 'preflight'), 'pair-');
const rows = {}, receipts = {};
const current = join(base, '../../../../experiments/refutation/budget.json');
const budget = read(existsSync(current) ? current : join(base, '../../../../experiments/ablation/budget.json'));
assert.equal(budget.chrome, '159.0.8154.113');
console.log(dir);
for (const side of ['old', 'fixed']) {
  const p = await prepare(project(join(base, side + '.json')), false);
  const {dir: session, report: r} = await runSession(p, 'baseline', dir, budget.chrome);
  console.log(side, r.status, r.stage, r.pageErrors, r.consoleErrors, r.error, r.facts?.map(f => f.alive));
  rows[side] = verifySession(session);
  receipts[side] = {sha256: digest(join(session, 'session.json')), script: p.details.scriptHash, ms: r.elapsedMs};
}
const result = compare(rows.old, rows.fixed);
save(join(dir, 'comparison.json'), {receipts, ...result});
assert.deepEqual(result.reasons, []);
assert.equal(result.before.retained, 3);
assert.equal(result.after.retained, 0);
console.log(result.status, receipts);
