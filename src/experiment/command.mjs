import assert from 'node:assert/strict';
import { existsSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { collect } from './capture.mjs';
import { analyze } from './tools.mjs';
import { score, verify } from './score.mjs';
import { read, unseal } from './io.mjs';
import { schedule, digest } from './protocol.mjs';

const options = {
  validate: ['--manifest'], run: ['--manifest', '--output'], capture: ['--manifest', '--output'],
  analyze: ['--run'], score: ['--run'], verify: ['--run'], static: ['--source', '--filter', '--registry'],
  suggest: ['--source', '--mapping']
};

function render(root, result) {
  return { status: result.status, directory: root, score: join(root, 'score.json'),
    trials: result.trials.map(t => ({ arm: t.arm, repeat: t.repeat, fixtureMatches: t.matched,
      triplet: t.triplet, tools: Object.fromEntries(Object.entries(t.findings).map(([k, v]) => [k, v.status])) })),
    comparativeVerdict: null };
}

export async function experiment([stage, ...args]) {
  assert.ok(Object.hasOwn(options, stage), 'Expected experiment validate|capture|analyze|score|run|verify|static|suggest');
  const opts = {};
  while (args.length) {
    const key = args.shift(), value = args.shift();
    if (!options[stage].includes(key) || Object.hasOwn(opts, key) || !value || value.startsWith('--'))
      throw Error('Invalid or duplicate experiment option ' + key);
    opts[key] = value;
  }
  const { '--run': existing, '--manifest': manifest, '--output': output = 'runs', '--source': source } = opts;
  if (stage === 'suggest') {
    assert.ok(source, 'Expected --source');
    return (await import('./suggest.mjs')).suggest(source, opts['--mapping']);
  }
  if (stage === 'static') {
    assert.ok(source, 'Expected --source');
    if (statSync(source).isDirectory()) {
      assert.ok(!opts['--registry'], '--registry requires a single file');
      return (await import('./static-directory.mjs')).scanDirectory(source, opts['--filter']);
    }
    assert.ok(!opts['--filter'], '--filter requires a directory');
    const report = (await import('./static.mjs')).inspectSource(source);
    if (opts['--registry']) {
      const { registryHint } = await import('./registry.mjs');
      report.registryHint = registryHint(source, opts['--registry'], report.sha256);
    }
    return report;
  }
  if (options[stage].includes('--run')) {
    assert.ok(existing, 'Expected --run');
    const root = realpathSync(existing);
    if (stage === 'verify' && existsSync(join(root, 'decision.json')))
      return (await import('../../experiments/decision/run.mjs')).verify(root);
    if (stage === 'verify' && existsSync(join(root, 'controls.json')))
      return (await import('./controls.mjs')).verifyControls(root);
    if (stage === 'analyze') return analyze(root);
    return render(root, stage === 'score' ? score(root) : verify(root));
  }
  assert.ok(manifest, 'Expected --manifest');
  const m = read(manifest);
  if (m.name === 'public-retention-pilot') {
    const { validate } = await import('../../experiments/decision/protocol.mjs');
    if (stage === 'validate') return validate(m);
    if (stage !== 'run') return { status:'unsupported', reason:'Decision calibration requires one-shot run' };
    return (await import('../../experiments/decision/run.mjs')).run(m,output);
  }
  if (m.schemaVersion === '1.1.0') {
    const { plan } = await import('./controls-protocol.mjs');
    if (stage === 'validate') return { status: 'completed', manifestHash: digest(m), jobs: plan(m).jobs };
    if (stage !== 'run') return { status: 'unsupported', reason: 'Paired controls require one-shot run' };
    return (await import('./controls.mjs')).runControls(m, output);
  }
  if (stage === 'validate') {
    return { status: 'completed', manifestHash: digest(m), jobs: schedule(m) };
  }
  const capture = collect(manifest, output, stage === 'run');
  if (stage === 'capture' || !capture.directory) return capture;
  const root = capture.directory;
  // One-shot only. Existing directories supplied to any other stage are
  // never pruned. Remove only fresh subdirectories of this invocation.
  const ids = unseal(root, 'capture').trials.map(t => t.report.runId);
  try {
    await analyze(root);
    score(root);
    return { ...render(root, verify(root)), rawHeapsKept: false };
  } finally {
    for (const id of ids) {
      assert.match(id, /^sample-[a-zA-Z0-9]{6}$/);
      rmSync(join(root, id), { recursive: true, force: true });
    }
  }
}
