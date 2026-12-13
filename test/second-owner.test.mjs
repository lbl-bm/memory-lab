import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { file, hash, read } from '../src/experiment/io.mjs';
import { registryHint } from '../src/experiment/registry.mjs';

const panel = file('experiments/second-owner/panel.ts');
const saved = read(file('experiments/second-owner/results.json'));
const run = (...args) => JSON.parse(execFileSync(process.execPath, args, { timeout: 60000, encoding: 'utf8' }));

test('a paired local lease does not discharge an independent export job', () => {
  const cli = [file('src/cli.mjs'), 'experiment', 'static', '--source', panel];
  const plain = run(...cli);
  const { registryHint: hint, ...rest } = run(...cli, '--registry', 'pendingExports');
  assert.deepEqual(rest, plain);
  assert.equal(plain.findings[0].status, 'paired');
  assert.equal(plain.findings[0].release.line, 19);
  assert.equal(hint.status, 'possible-escape');
  assert.deepEqual(hint.write, { line: 17, column: 7 });
  assert.equal(hint.boundary, 'unknown');
  assert.equal(hint.leakVerdict, null);

  const live = run('--expose-gc', file('experiments/second-owner/run.mjs'));
  assert.equal(live.source, plain.sha256);
  assert.equal(live.source, saved.source);
  assert.equal(live.driver, saved.driver);
  for (const { rows } of [live, saved]) {
    assert.deepEqual(rows.map(r => [r.policy, r.afterClose.boundary, r.afterClose.alive, r.afterWait]), [
      ['stale', 'past-completion', true, true], ['on-time', 'released', false, false],
      ['deferred', 'export-pending', true, true]
    ]);
    for (const { cleanup, afterClose: a, afterRelease: b } of rows) {
      assert.deepEqual(cleanup, { calls: 1, removedExact: true });
      assert.ok(a.callbackGone && b.callbackGone);
      assert.equal(Boolean(a.mapPath), a.alive);
      assert.equal(a.response, a.boundary === 'export-pending' ? null : 'page-1');
      assert.equal(b.response, 'page-1');
      assert.equal(b.alive, false);
      assert.equal(b.mapPath, null);
      assert.notEqual(a.siblingReply, b.siblingReply);
    }
  }
});

test('ambiguous or dynamic registry writes abstain', () => {
  const dir = mkdtempSync(join(tmpdir(), 'registry-test-'));
  const path = join(dir, 'example.ts'), src = readFileSync(panel, 'utf8');
  try {
    for (const input of [
      src.replace('.set(', "['set']("), src.replace("'A'", 'key'), src.replace(', this)', ', other)'),
      src.replace('session: Session', 'session: Session, pendingExports: Map<any, any>'),
      src.replace('pendingExports.set', 'const alias = pendingExports; alias.set'),
      src.replace('new Map', 'new WeakMap'), src.replace('session.ping()', 'eval(code)')
    ]) {
      writeFileSync(path, input);
      assert.equal(registryHint(path, 'pendingExports', hash(path)).status, 'unknown');
    }
    assert.throws(() => registryHint(path, 'pendingExports', hash(panel)), /Source changed/);
  } finally { rmSync(dir, { recursive: true }); }
});
