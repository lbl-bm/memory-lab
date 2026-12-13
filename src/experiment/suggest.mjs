import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectSource } from './static.mjs';
import { hash, read } from './io.mjs';
import { plan, fixture } from './controls-protocol.mjs';

// Mapping is data. Never load target modules, interpret selectors or run commands.
export function suggest(path, mapping) {
  const result = inspectSource(path);
  const suspects = result.findings.filter(f => f.status === 'suspect');
  const base = { schemaVersion: '1.0.0', file: result.file, sha256: result.sha256,
    integrated: false, executed: false, confidence: 'local-syntax-only', leakVerdict: null };
  if (!mapping || !suspects.length) return { ...base, status: 'abstain', suspects, steps: null,
    missing: !suspects.length ? ['a local suspect'] :
      ['source-bound mapping', 'trigger condition', 'route and locators or handler input',
        'owner close and task completion', 'live sibling and measurement'] };
  const m = read(mapping);
  assert.equal(m.version, 1);
  assert.equal(m.sourceHash, result.sha256, 'Mapping source drift');
  const hint = suspects.find(f => f.function === m.symbol && f.acquire.line === m.line);
  assert.ok(hint, 'Mapping must match the exact acquisition');
  const node = m.kind === 'local-node';
  assert.ok(node || m.kind === 'spa-template');
  const required = ['guard', 'resource', 'owner', 'teardown', 'sibling', 'measurement',
    ...node ? [] : ['home', 'target', 'open', 'back', 'ready', 'control', 'settle']];
  const missing = required.filter(k => typeof m[k] !== 'string' || !m[k].trim());
  if (node && (!m.input?.mode || !m.control?.mode)) missing.push('input and control modes');
  if (missing.length) return { ...base, status: 'abstain', suspects, missing, steps: null };
  const text = readFileSync(path, 'utf8');
  assert.equal(text.split(/\r?\n/)[m.line - 2]?.trim(), m.guard, 'Guard mismatch');
  const common = { ...base, status: 'completed', kind: m.kind, mappingHash: hash(mapping),
    acquisition: hint, hypothesis: { resource: m.resource, owner: m.owner, guard: m.guard },
    unknowns: ['mapping accuracy', 'actual callback lifetime', 'other owners', 'safe repair'] };
  const shared = { teardown: m.teardown, siblingCheck: m.sibling, measure: m.measurement, control: m.control };
  if (!node) {
    assert.ok(Number.isInteger(m.cycles) && m.cycles > 0 && m.cycles <= 5);
    return { ...common, steps: { setup: m.home, action: m.open, expect: [m.target, m.ready],
      back: m.back, cycles: m.cycles, settle: m.settle, ...shared } };
  }
  const manifest = fixture('manifest.json');
  assert.equal(m.manifestSha256, hash(manifest), 'Load specification drift');
  const { base: controls, jobs } = plan(read(manifest));
  assert.equal(m.input.mode, jobs[0].config.sample);
  assert.equal(m.control.mode, jobs.find(j => j.name === 'normal').config.sample);
  assert.equal(result.sha256, hash(fixture(jobs[0].config.revision + '.ts')));
  return { ...common, steps: { setup: 'Local synthetic session with one active sibling',
    action: m.input, seed: controls.input.seed, size: controls.input.size,
    cycles: controls.load.cycles, repetitions: controls.load.repetitions,
    settle: controls.checkpoints.followup, ...shared,
    command: ['node', 'src/cli.mjs', 'experiment', 'run', '--manifest', 'experiments/controls/manifest.json'] } };
}
