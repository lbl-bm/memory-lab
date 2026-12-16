import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hash } from '../src/config.mjs';

const root = new URL('../experiments/decision/', import.meta.url);
const text = path => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
const json = path => JSON.parse(text(path));
const addon = file => json('vscode-addon/' + file);

test('the original decision policy, inventory and published results remain frozen', () => {
  assert.equal(hash(text('cases.json')), 'db5b2ff374d59ddb4ce56bdb9b41fc804aa1d54f313ee51d72f3571e81f536da');
  assert.equal(hash(text('PLAN.md')), 'c151ae8dd3174354144f94b503bbd549f47bdbf123b8b134e45921d3ebe8c9b5');
  for (const name of ['decision', 'labels', 'review']) {
    const path = 'evidence/' + name + '.json';
    assert.equal(hash(text(path)), json(path + '.sha256'));
  }
});

test('only three candidate pairs, no Node regression or answers in the browser workload', () => {
  const { cases } = addon('cases.json');
  const key = addon('evaluator/key.json').cases;
  const manifest = addon('manifest.json');
  assert.equal(manifest.partition, 'known-calibration');
  assert.equal(manifest.mode, 'Standard');
  assert.equal(manifest.memsafe, false);
  assert.deepEqual(cases.map(c => c.id), ['VS01','VS02','VS03','VS-R01']);
  assert.deepEqual(key.map(k => k.id), cases.map(c => c.id));
  const all = [...json('cases.json').cases, ...cases];
  assert.equal(new Set(all.map(c => c.id)).size, 12);
  assert.deepEqual(manifest.builds.map(b => b.id), cases.filter(c => c.status === 'candidate').map(c => c.id));
  assert.equal(manifest.builds[0].node, '24.18.0');
  for (const c of cases) {
    for (const field of ['setup','trigger','return','completion','sibling','negative']) assert.ok(c[field]);
    assert.doesNotMatch(JSON.stringify(c), /github\.com|[a-f0-9]{40}|criterion/);
  }
  for (const k of key.slice(0, 3)) {
    assert.match(k.before, /^[a-f0-9]{40}$/);
    assert.match(k.fixed, /^[a-f0-9]{40}$/);
    assert.notEqual(k.before, k.fixed);
  }
  assert.equal(cases[3].tier, 'node');
  assert.equal(cases[3].status, 'known-regression');
  assert.equal(key[3].archive, '72e280b');
});
