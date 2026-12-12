import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../src/heap-identity.mjs';

const root = resolve(process.argv[2]);
if (process.argv[3] === '--worker') {
  const { predict } = await import('./predict.mjs');
  process.stdout.write(JSON.stringify(predict(root), null, 2) + '\n');
} else {
  const dir = mkdtempSync(join(root, 'event-replay-'));
  const records = [];
  for (const input of ['input-0', 'input-1']) {
    const folder = join(root, input);
    const series = join(folder, 'series.json'), events = join(folder, 'events.json');
    const heaps = JSON.parse(readFileSync(series)).points.map(p => join(folder, p.path));
    const digest = path => sha256(readFileSync(path));
    const bytes = path => statSync(path).size;
    const hashes = [...heaps, events, series].map(digest);
    assert.equal(new Set(hashes.slice(0, 3)).size, 3);
    const start = performance.now();
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), folder, '--worker'],
      { cwd: dir, timeout: 60000, env: { TZ: 'UTC' } });
    const ms = Math.round(performance.now() - start);
    assert.equal(run.status, 0, run.stderr.toString());
    assert.deepEqual([...heaps, events, series].map(digest), hashes);
    assert.equal(sha256(run.stdout), digest(join(folder, 'prediction.json')));
    const out = join(dir, input + '.json');
    writeFileSync(out, run.stdout, { flag: 'wx' });
    records.push({ input, hashes, rawBytes: heaps.reduce((n, p) => n + bytes(p), 0),
      extraBytes: bytes(events) + bytes(series), ms, stdout: run.stdout.length,
      stderr: run.stderr.length, exit: run.status, sha256: sha256(run.stdout) });
  }
  writeFileSync(join(dir, 'results.json'), JSON.stringify(records, null, 2) + '\n', { flag: 'wx' });
  console.log(dir, records.map(r => [r.ms, r.stdout, r.extraBytes]));
}
