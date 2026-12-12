import { fork, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { predict } from './predict.mjs';
import { sha256 } from '../../src/heap-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../runs');
const read = path => JSON.parse(readFileSync(path));
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const digest = path => sha256(readFileSync(path));
const arm = process.argv[2];
assert.ok(arm === 'before' || arm === 'after');
mkdirSync(root, { recursive: true });
const dir = arm === 'before' ? mkdtempSync(join(root, 'provider-')) : resolve(process.argv[3]);
console.log(dir);
const code = Object.fromEntries(['PLAN.md', 'capture.mjs', 'event-probe.mjs', 'predict.mjs', 'run.mjs', 'pnpm-lock.yaml']
  .map(f => [f, digest(join(here, f))]));
if (arm === 'after') {
  const seal = read(join(dir, 'prediction-seal.json'));
  assert.deepEqual(seal.code, code);
  assert.equal(seal.prediction, digest(join(dir, 'input-0/prediction.json')));
}
const id = arm === 'before' ? 'input-0' : 'input-1', folder = join(dir, id);
mkdirSync(folder);
const script = join(here, 'capture.mjs');
const opts = { cwd: here, env: { TZ: 'UTC' }, execArgv: ['--expose-gc'] };
const child = fork(script, [arm, folder], opts);
const exit = once(child, 'exit');
try {
  const [ready] = await Promise.race([once(child, 'message'), exit]);
  assert.equal(ready, 'ready');
  const started = performance.now();
  const prediction = predict(folder);
  const wallMs = Math.round(performance.now() - started);
  save(join(folder, 'prediction.json'), prediction);
  const mark = { code, prediction: digest(join(folder, 'prediction.json')), wallMs,
    heaps: read(join(folder, 'events.json')).checkpoints.map(c => c.sha256),
    labels: digest(join(folder, 'oracle.json')) };
  save(join(dir, arm === 'before' ? 'prediction-seal.json' : 'after-seal.json'), mark);
  child.send(prediction.order);
  const [status] = await exit;
  assert.equal(status, 0);
  const replay = spawnSync(process.execPath, ['--expose-gc', script, arm, folder, '--bare'],
    { cwd: here, env: opts.env, timeout: 30000, stdio: 'inherit' });
  assert.equal(replay.status, 0);
  const natural = read(join(folder, 'oracle.json')), bare = read(join(folder, 'bare.json'));
  const states = rows => rows.map(r => r.alive);
  assert.deepEqual(states(natural.current), states(bare.current));
  const intervention = read(join(folder, 'intervention.json'));
  const events = read(join(folder, 'events.json')).checkpoints.at(-1).observation;
  save(join(folder, 'summary.json'), { arm, mark, natural, bare, prediction, intervention, events });
  console.log(JSON.stringify({ arm, mark: mark.prediction, status: prediction.status,
    first: prediction.groups[0]?.[0], alive: states(natural.current),
    after: intervention.steps.map(s => states(s.current)) }));
} finally { if (child.exitCode === null && !child.signalCode) child.kill(); }

if (arm === 'after') {
  const labels = ['input-0', 'input-1'].map(id => {
    const source = join(dir, id);
    const { arm, natural, events } = read(join(source, 'summary.json'));
    const points = read(join(source, 'series.json')).points;
    const heaps = points.map(p => {
      const raw = readFileSync(join(source, p.path));
      return { phase: p.phase, bytes: raw.length, sha256: sha256(raw) };
    });
    const positives = natural.current.filter(r => r.alive).map(r => {
      const matches = events.entries.filter(e => e.active && e.scope === 'session-' + r.cycle);
      return { receiver: r.id, subscription: matches.length === 1 ? [matches[0].entry, matches[0].callback, r.id] : [] };
    });
    return { id, kind: 'provider', mode: 'mounted', arm, heaps, positives, shared: [natural.liveId],
      behavior: { checks: natural.checks, attempts: natural.attempts }, ledgerSha256: digest(join(source, 'owners.json')) };
  });
  save(join(dir, 'labels.json'), labels);
  save(join(dir, 'seal.json'), { sha256: digest(join(dir, 'labels.json')), plan: digest(join(here, '../triplet/PLAN.md')) });
}
