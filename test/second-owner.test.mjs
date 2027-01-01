import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../src/heap-identity.mjs';

test('exact listener cleanup leaves a second owner until the corresponding export ends and releases it', () => {
  const file = name => fileURLToPath(new URL('../experiments/second-owner/' + name, import.meta.url));
  const {source, driver, rows} = JSON.parse(execFileSync(process.execPath, ['--expose-gc', file('run.mjs')],
    { timeout: 60000, windowsHide: true, encoding: 'utf8' }));
  assert.equal(source, sha256(readFileSync(file('panel.ts'))));
  assert.equal(driver, sha256(readFileSync(file('run.mjs'))));
  assert.deepEqual(rows.map(r => [r.policy, r.afterClose.boundary, r.afterClose.alive, r.afterWait]), [
    ['stale', 'past-completion', true, true],
    ['on-time', 'released', false, false],
    ['deferred', 'export-pending', true, true]
  ]);
  for (const {cleanup, afterClose: a, afterRelease: b} of rows) {
    assert.deepEqual(cleanup, {calls: 1, removedExact: true});
    assert.ok(a.callbackGone && b.callbackGone);
    assert.equal(Boolean(a.mapPath), a.alive);
    assert.equal(a.response, a.boundary === 'export-pending' ? null : 'page-1');
    assert.equal(b.response, 'page-1');
    assert.equal(b.alive, false);
    assert.equal(b.mapPath, null);
    assert.notEqual(a.siblingReply, b.siblingReply);
  }
});
