import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../heap-identity.mjs';

export const repo = fileURLToPath(new URL('../../', import.meta.url));
export const file = path => join(repo, path);
export const read = path => JSON.parse(readFileSync(path));
export const hash = path => sha256(readFileSync(path));
export function save(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

export function seal(root, stage, value) {
  const path = join(root, stage + '.json');
  save(path, value);
  const digest = hash(path);
  save(path + '.sha256', digest);
  return digest;
}
export function unseal(root, stage) {
  const path = join(root, stage + '.json');
  const raw = readFileSync(path);
  assert.equal(sha256(raw), read(path + '.sha256'), stage + ' digest mismatch');
  return JSON.parse(raw);
}
export function sources() {
  const pkg = read(file('package.json'));
  const meta = file('node_modules/memlab/package.json');
  const files = ['package.json', 'pnpm-lock.yaml', 'experiments/triplet/screen.mjs',
    'experiments/controlled/render.mjs', 'experiments/controlled/r1.mjs', 'experiments/controlled/r2.mjs',
    ...readdirSync(file('src'), { recursive: true }).filter(p => p.endsWith('.mjs')).sort().map(p => 'src/' + p)];
  return { files: Object.fromEntries(files.map(p => [p, hash(file(p))])),
    packages: { memory: pkg.version, native: pkg.version, meta: existsSync(meta) ? read(meta).version : null,
      typescript: read(file('node_modules/typescript/package.json')).version },
    node: process.versions.node, v8: process.versions.v8, platform: process.platform, arch: process.arch };
}

// Only allow generated regular files inside the capture's own directory.
export function checkRaw(root, trial) {
  const folder = join(root, trial.report.runId);
  assert.equal(realpathSync(folder), resolve(folder));
  assert.equal(hash(join(folder, 'report.json')), trial.reportSha256);
  assert.deepEqual(read(join(folder, 'report.json')), trial.report);
  for (const a of trial.report.artifacts) {
    const path = join(folder, a.path);
    const info = lstatSync(path);
    assert.ok(info.isFile() && info.size === a.bytes, 'Snapshot unavailable or size changed');
    assert.equal(hash(path), a.sha256, 'Snapshot digest mismatch at ' + a.phase);
  }
  return folder;
}
