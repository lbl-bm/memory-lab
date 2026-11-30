import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [data, oldEngine, newEngine, output] = process.argv.slice(2).map(p => resolve(p));
await mkdir(output);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const guard = { defaults: [], rejected: [] };
async function run(engine, series, dest, ranked = false) {
  const args = [join(engine, 'src', 'cli.mjs'), 'candidates', '--series', series, '--output', dest];
  if (ranked) args.push('--rank-retention');
  const proc = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 90000, windowsHide: true });
  assert.ok([0, 2].includes(proc.status), proc.stderr || proc.error?.message);
  const envelope = JSON.parse(proc.stdout);
  return { report: await read(envelope.resultPath), md: await readFile(envelope.markdownPath), args };
}
const freeze = await read(join(data, 'freeze.json'));
for (const spec of freeze.cases) {
  const series = join(data, spec.id, 'series.json');
  const a = await run(oldEngine, series, join(output, spec.id, 'old')), b = await run(newEngine, series, join(output, spec.id, 'new'));
  assert.equal(a.report.retentionRanking, undefined);
  assert.equal(b.report.retentionRanking, undefined);
  delete a.report.resources; delete b.report.resources;
  assert.deepEqual(a.report, b.report);
  assert.deepEqual(a.md, b.md);
  guard.defaults.push({ id: spec.id, jsonWithoutRuntimeSha256: hash(JSON.stringify(a.report)), markdownSha256: hash(a.md), args: [a.args, b.args] });
}
const folder = join(data, 'D01');
const raw = await read(join(folder, 'series.json'));
for (const p of raw.points) p.path = join(folder, p.path);
for (const [reason, change] of [
  ['listener-snapshot-digest-mismatch', i => { i.checkpoints.at(-1).snapshotSha256 = '0'.repeat(64); }],
  ['unverified-engine-profile', i => { i.profile.jsVersion = 'unmeasured'; }],
  ['incomplete-or-changing-listener-inventory', i => { i.checkpoints.at(-1).after[0].entries.length = 0; }],
]) {
  const changed = structuredClone(raw);
  change(changed.listenerInventory);
  const path = join(output, reason + '.json');
  await writeFile(path, JSON.stringify(changed), { flag: 'wx' });
  const result = await run(newEngine, path, join(output, reason), true);
  assert.equal(result.report.retentionRanking.listenerWitness.reason, reason);
  assert.equal(result.report.retentionRanking.ranked.some(r => r.growthBasis === 'registered-listener-cohort'), false);
  guard.rejected.push({ reason, args: result.args });
}
await writeFile(join(output, 'guards.json'), JSON.stringify(guard, null, 2) + '\n', { flag: 'wx' });
console.log(guard.defaults.length, 'default CLI pairs identical;', guard.rejected.length, 'invalid inventories rejected');
