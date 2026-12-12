import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../src/heap-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, '../..');
const root = resolve(process.argv[2]), out = mkdtempSync(join(root, 'analysis-'));
console.log(out);
const read = path => JSON.parse(readFileSync(path));
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const digest = path => sha256(readFileSync(path));
const bytes = path => statSync(path).size;
const seal = read(join(root, 'seal.json'));
assert.equal(seal.sha256, digest(join(root, 'labels.json')));
assert.equal(seal.plan, digest(join(here, 'PLAN.md')));
assert.equal(read(join(repo, 'node_modules/memlab/package.json')).version, '2.0.6');
const inputs = readdirSync(root).filter(n => /^input-\d+$/.test(n)).sort();
assert.ok(inputs.length > 0);
const runs = [];
for (const input of inputs) {
  const source = join(root, input), folder = join(out, input);
  mkdirSync(folder);
  const manifest = join(source, 'series.json'), ledger = join(source, 'owners.json');
  const withheld = join(source, 'withheld.json'), points = read(manifest).points;
  const heaps = points.map(p => resolve(source, p.path));
  const hashes = heaps.map(digest);
  assert.equal(new Set(hashes).size, 3);
  assert.deepEqual(hashes, read(ledger).checkpoints.map(p => p.sha256));
  const arms = {};
  function run(name, command, extra = []) {
    const wd = join(folder, name);
    mkdirSync(wd);
    const args = command(wd);
    assert.deepEqual(heaps.map(digest), hashes);
    const sem = extra.map(digest);
    const start = performance.now();
    const child = spawnSync(process.execPath, args, {
      cwd: wd, timeout: 120000, maxBuffer: 64 * 1024 ** 2,
      env: { TZ: 'UTC', PATH: process.env.PATH, HOME: wd, NO_COLOR: '1' }
    });
    const ms = Math.round(performance.now() - start);
    assert.deepEqual(heaps.map(digest), hashes);
    assert.deepEqual(extra.map(digest), sem);
    const files = readdirSync(wd, { recursive: true }).filter(path => statSync(join(wd, path)).isFile());
    const fileBytes = files.reduce((n, path) => n + bytes(join(wd, path)), 0);
    writeFileSync(join(wd, 'stdout.txt'), child.stdout ?? '');
    writeFileSync(join(wd, 'stderr.txt'), child.stderr ?? '');
    arms[name] = { ms, exit: child.status, signal: child.signal, error: child.error?.code,
      stdout: child.stdout?.length ?? 0, stderr: child.stderr?.length ?? 0, fileBytes,
      totalOutput: fileBytes + (child.stdout?.length ?? 0) + (child.stderr?.length ?? 0),
      rawBytes: heaps.reduce((n, h) => n + bytes(h), 0), extraBytes: extra.reduce((n, h) => n + bytes(h), 0),
      hashedBeforeAndAfter: true };
    save(join(wd, 'measurement.json'), { args, hashes, sem, ...arms[name] });
    console.log(input, name, ms, child.status, fileBytes);
  }
  for (const [name, flags] of [['meta', []], ['meta-all-js', ['--trace-all-objects=selected-js-objects']]]) {
    run(name, wd => ['--expose-gc', '--max-old-space-size=4096', '--import', join(here, 'terminal.mjs'),
      join(repo, 'node_modules/memlab/bin/memlab'), 'find-leaks', '--baseline', heaps[0], '--target', heaps[1],
      '--final', heaps[2], '--work-dir', wd, ...flags]);
  }
  for (const [name, side] of [['original', null], ['original-owner', ledger]]) {
    run(name, wd => [join(repo, 'src/cli.mjs'), 'candidates', '--series', manifest, '--output', wd,
      ...(side ? ['--ownership', side] : [])], side ? [manifest, side] : [manifest]);
  }
  for (const [name, side] of [['triplet', null], ['triplet-owner', ledger], ['triplet-withheld', withheld]]) {
    run(name, wd => ['--expose-gc', '--max-old-space-size=512', join(here, 'screen.mjs'), manifest, join(wd, 'screen.json'),
      ...(side ? ['--ownership', side] : [])], side ? [manifest, side] : [manifest]);
  }
  runs.push({ input, hashes, arms });
}
assert.equal(seal.sha256, digest(join(root, 'labels.json')));
save(join(out, 'measurements.json'), { node: process.version, seal, runs });
