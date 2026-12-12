import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../src/heap-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, '../..');
const read = path => JSON.parse(readFileSync(path));
const hash = path => sha256(readFileSync(path));
const bytes = path => statSync(path).size;
const filter = join(here, 'ledger-filter.cjs');
const runs = process.argv.slice(2);
assert.ok(runs.length > 0);
const root = mkdtempSync(join(repo, 'runs/filter-'));
console.log(root);
const records = [];
for (const [i, path] of runs.entries()) {
  const source = resolve(path);
  assert.equal(hash(join(source, 'labels.json')), read(join(source, 'seal.json')).sha256);
  for (const input of readdirSync(source).filter(f => /^input-\d+$/.test(f)).sort()) {
    const folder = join(source, input);
    const points = read(join(folder, 'series.json')).points;
    if (points[1].phase !== 'target') continue;
    const ledger = join(folder, existsSync(join(folder, 'events.json')) ? 'events.json' : 'owners.json');
    const heaps = points.map(p => resolve(folder, p.path));
    const hashes = read(ledger).checkpoints.map(p => p.sha256), ledgerHash = hash(ledger);
    for (const policy of ['active', 'deadline']) {
      const wd = join(root, i + '-' + input + '-' + policy);
      mkdirSync(wd);
      const decisions = join(wd, 'decisions.json');
      assert.deepEqual(heaps.map(hash), hashes);
      const time = performance.now();
      const job = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=4096', '--import',
        join(here, 'terminal.mjs'), join(repo, 'node_modules/memlab/bin/memlab'), 'find-leaks',
        '--baseline', heaps[0], '--target', heaps[1], '--final', heaps[2], '--work-dir', wd, '--leak-filter', filter],
        { cwd: wd, timeout: 120000, maxBuffer: 64 * 1024 ** 2, env: {
          PATH: process.env.PATH, HOME: wd, TZ: 'UTC', NO_COLOR: '1',
          ML_POLICY: policy, ML_LEDGER: ledger, ML_DECISIONS: decisions
        } });
      const ms = Math.round(performance.now() - time);
      writeFileSync(join(wd, 'stdout.txt'), job.stdout);
      writeFileSync(join(wd, 'stderr.txt'), job.stderr);
      assert.deepEqual(heaps.map(hash), hashes);
      assert.equal(ledgerHash, hash(ledger));
      assert.equal(job.status, 0, job.stderr.toString().slice(-400));
      const evidence = read(decisions);
      assert.ok(evidence.initialized && evidence.calls > 0);
      const doc = join(wd, 'data/out/leaks.txt'), text = readFileSync(doc, 'utf8');
      const paths = text.split(/^--Similar leaks in this run: \d+--/m).slice(1).map(s =>
        [...s.matchAll(/\) @(\d+) \[/g)].map(m => Number(m[1])));
      assert.ok(paths.every(p => p.length));
      assert.equal(paths.length, Number(/------(\d+) clusters?------/.exec(text)?.[1]));
      const totalOutput = readdirSync(wd, { recursive: true }).map(p => join(wd, p)).filter(p => statSync(p).isFile())
        .reduce((n, p) => n + bytes(p), 0);
      records.push({ run: i, input, policy, hashes, ledgerHash, rawBytes: heaps.reduce((n, p) => n + bytes(p), 0),
        extraBytes: bytes(ledger), ms, exit: job.status, calls: evidence.calls, projected: evidence.projected,
        accepted: evidence.accepted, paths, documentBytes: bytes(doc), documentSha256: hash(doc),
        totalOutput, stdout: job.stdout.length, stderr: job.stderr.length });
      console.log(i, input, policy, ms, evidence.accepted.length, paths.length);
    }
  }
}
for (const record of records) {
  const label = read(join(runs[record.run], 'labels.json')).find(r => r.id === record.input);
  assert.deepEqual(label.heaps.map(h => h.sha256), record.hashes);
  const targets = label.positives.map(t => t.receiver);
  const endpoints = record.paths.map(p => p.at(-1));
  record.score = { kind: label.kind, arm: label.arm, positives: targets.length,
    accepted: targets.filter(id => record.accepted.includes(id)),
    direct: targets.filter(id => endpoints.includes(id)),
    controlAccepted: label.shared.filter(id => record.accepted.includes(id)),
    controlDirect: label.shared.filter(id => endpoints.includes(id)) };
}
writeFileSync(join(root, 'results.json'), JSON.stringify({ filterSha256: hash(filter), records }, null, 2) + '\n', { flag: 'wx' });
