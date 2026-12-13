// Opt-in integration check. Test only a new temporary capture, never user files.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { file, read, save } from '../../src/experiment/io.mjs';

const temporary = mkdtempSync(join(tmpdir(), 'controlled-smoke-'));
function cli(stage, args, expected = 0) {
  const run = spawnSync(process.execPath, [file('src/cli.mjs'), 'experiment', stage, ...args],
    { encoding: 'utf8', timeout: 240000 });
  assert.equal(run.status, expected, run.stderr || run.stdout);
  return JSON.parse(run.stdout);
}
try {
  const m = read(file('experiments/controlled/manifest.json'));
  m.siblings = [];
  m.load.repetitions = 1;
  m.checkpoints.mode = 'triplet';
  const path = join(temporary, 'triplet.json');
  save(path, m);
  const { directory } = cli('capture', ['--manifest', path, '--output', temporary]);
  const { trials } = read(join(directory, 'capture.json'));
  const { runId, artifacts } = trials[0].report;
  assert.deepEqual(artifacts.map(a => a.phase), ['baseline', 'target', 'followup']);
  const target = join(directory, runId, artifacts[1].path);
  const bytes = readFileSync(target);
  const changed = Buffer.from(bytes);
  changed[changed.length - 1] ^= 1;
  writeFileSync(target, changed);
  const bad = cli('analyze', ['--run', directory], 1);
  assert.match(bad.error.message, /digest mismatch at target/);
  writeFileSync(target, bytes);
  cli('analyze', ['--run', directory]);
  const scored = cli('score', ['--run', directory]);
  const verified = cli('verify', ['--run', directory]);
  assert.deepEqual(scored, verified);
  const { analyses: [tools] } = read(join(directory, 'analysis.json'));
  assert.deepEqual(tools.meta.inputs, tools.memory.inputs);
  assert.equal(tools.native.status, 'unsupported');
  assert.equal(tools.native.count, null);
  assert.equal(tools.native.command, null);
  // Neither a different phase nor a sidecar may silently fall back to
  // a different experiment. Check both unsupported paths through the CLI.
  function checkUnsupported(name, comparison) {
    const manifest = join(temporary, name + '.json');
    save(manifest, { ...m, comparison });
    const result = cli('run', ['--manifest', manifest, '--output', temporary], 2);
    assert.equal(result.status, 'unsupported');
    assert.equal(result.trials[0].triplet, 'unavailable');
    return read(join(result.directory, 'analysis.json')).analyses[0];
  }
  const first = checkUnsupported('first', { phases: ['baseline', 'target', 'final'], evidence: 'off' });
  assert.equal(first.meta.inputs.at(-1).phase, 'final');
  assert.equal(first.meta.inputs.at(-1).cycle, 1);
  assert.equal(first.meta.completion, 'completed');
  assert.equal(first.memory.status, 'unsupported');
  const side = checkUnsupported('sidecar', { ...m.comparison, evidence: 'shared' });
  assert.deepEqual(side.meta.evidence, side.memory.evidence);
  assert.ok(Object.values(side).every(a => a.status === 'unsupported' && a.command === null && a.count === null));
  const spa = join(temporary, 'spa.json');
  m.scenario.driver = 'spa-aba';
  save(spa, m);
  const browser = cli('run', ['--manifest', spa, '--output', temporary], 2);
  assert.equal(browser.status, 'unsupported');
  console.log(JSON.stringify({ alteredByte: bad.error.message, splitStages: scored.status, triplet: scored.trials[0],
    native: tools.native.reason, browser: browser.status, firstFinal: first.meta.inputs.at(-1),
    firstScreen: first.memory.status, sharedPacket: side.meta.evidence.sha256, sharedStatus: side.meta.status }));
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
