import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { buildHandoff } from '../handoff.mjs';
import { resolveCaptureInputs, sameInputHashes } from '../capture-evidence.mjs';
import { validateCandidateSeries } from '../candidates.mjs';
import { growthRule } from '../snapshot-growth.mjs';
import { checkRaw, file, hash, read, repo, save, seal, unseal } from './io.mjs';
import { digest, equalInputs, select } from './protocol.mjs';
import { reopen } from './capture.mjs';

const cli = file('src/cli.mjs');
const back = p => p === 'final' ? 'back' : p;
function series(folder, report, inputs, native) {
  const data = { schemaVersion: '0.1.0', rootIds: [1],
    identity: { kind: 'same-isolate', asserted: true, epochId: report.runId,
      statement: 'One isolated Node process from start through teardown.' },
    points: inputs.map(({ phase, cycle, sha256 }) => ({
      phase: native ? back(phase) : phase, cycle, sha256, path: report.artifacts.find(a => a.phase === phase && a.cycle === cycle).path
    })) };
  if (native) validateCandidateSeries(data);
  const path = join(folder, native ? 'series.json' : 'triplet.json');
  save(path, data);
  return path;
}

export const tools = {
  meta: {
    profile: 'triplet',
    args: ({ folder, inputs }) => [cli, 'analyze', '--run', folder, '--final-phase', inputs.at(-1).phase],
    async output({ folder }, stdout) {
      const handoff = await buildHandoff(folder, join(stdout.workDir, 'analysis.json'));
      assert.equal(handoff.status, 'review-required');
      return { invocation: stdout, handoff: handoff.status, result: read(stdout.candidateFile) };
    }
  },
  memory: {
    profile: 'triplet',
    unsupported: ({ inputs }) => inputs.at(-1).phase !== 'followup' && 'Frozen triplet screen requires followup',
    args: ({ folder, report, inputs }) => ['--expose-gc', '--max-old-space-size=512',
      file('experiments/triplet/screen.mjs'), series(folder, report, inputs, false), join(folder, 'screen.json')],
    output: ({ folder }) => ({ result: read(join(folder, 'screen.json')) })
  },
  native: {
    profile: 'returns',
    unsupported: ({ inputs }) => inputs.filter(p => back(p.phase) === 'back').length < growthRule.minimumBackSamples &&
      'Native candidates requires at least three completed returns',
    args: ({ folder, report, inputs }) => [cli, 'candidates', '--series',
      series(folder, report, inputs, true), '--output', folder],
    output: (_, stdout) => ({ invocation: stdout, result: read(stdout.resultPath) })
  }
};

export function inspect(name, data, inputs, version) {
  const { invocation, result } = data;
  if (name === 'meta') {
    assert.equal(invocation.engine.version, version);
    assert.equal(invocation.engine.api, 'findLeaksBySnapshotFilePaths');
    assert.equal(data.handoff, 'review-required');
    assert.equal(invocation.inputFinalPhase, inputs.at(-1).phase);
    assert.ok(invocation.inputsMatchAfterAnalysis && sameInputHashes(invocation.inputSnapshots, inputs));
    assert.ok(Array.isArray(result));
    assert.equal(result.length, invocation.candidateCount);
    return { count: result.length, completion: invocation.status };
  }
  if (name === 'memory') {
    assert.deepEqual(result.inputs, inputs.map(p => p.sha256));
    return { count: result.groups.length, completion: result.limited ? 'limited' : 'completed' };
  }
  assert.deepEqual(result.input.points.map(p => [p.phase, p.cycle, p.sha256]),
    inputs.map(p => [back(p.phase), p.cycle, p.sha256]));
  assert.equal(result.status, invocation.status);
  return { count: result.groups.length, completion: result.status };
}

function evidence(report, comparison) {
  if (comparison.evidence === 'off') return { mode: 'off' };
  const packet = { manualContract: null, staticHints: null, runtimeObservations: report.observations };
  return { mode: 'shared', sha256: digest(packet), packet };
}
function describe(name, trial, capture) {
  const { report } = trial;
  const { comparison, tools: config } = capture.manifest;
  return { name, runId: report.runId, profile: tools[name].profile,
    version: capture.sources.packages[name], settings: config[name],
    inputs: select(report, comparison, name), evidence: evidence(report, comparison) };
}
export function reason(spec) {
  if (spec.version !== spec.settings.version) return 'Tool unavailable or version differs from pin';
  if (spec.evidence.mode !== 'off') return 'Adapter cannot pass a shared sidecar to both engines';
  return tools[spec.name].unsupported?.(spec) || null;
}
const absent = { count: null, completion: null, command: null, elapsedMs: null, exit: null, machineSha256: null };
function outcome({ count, completion }) {
  if (completion === 'limited' || completion === 'incomplete') return 'incomplete';
  return count ? 'completed' : 'abstain';
}
export async function execute(root, trial, capture, name) {
  const spec = describe(name, trial, capture);
  const unsupported = reason(spec);
  if (unsupported) return { ...spec, ...absent, status: 'unsupported', reason: unsupported };
  const folder = checkRaw(root, trial);
  if (spec.profile === 'triplet') {
    const selected = await resolveCaptureInputs(folder, trial.report, spec.inputs.at(-1).phase);
    assert.ok(selected.provenance === 'verified' && sameInputHashes(selected.hashes, spec.inputs));
  }
  const adapter = tools[name], context = { folder, report: trial.report, inputs: spec.inputs };
  const args = adapter.args(context);
  const relative = str => str.replaceAll(root, '$RUN').replaceAll(repo, '$REPO/');
  const command = ['node', ...args.map(relative)];
  const start = performance.now();
  const child = spawnSync(process.execPath, args, { cwd: folder, timeout: 200000, maxBuffer: 8 * 1024 ** 2,
    encoding: 'utf8', env: { TZ: 'UTC', HOME: folder, NO_COLOR: '1' } });
  const elapsedMs = Math.round(performance.now() - start);
  checkRaw(root, trial);
  const measurement = { ...spec, ...absent, command, elapsedMs, exit: child.status };
  if (child.status !== 0 && !(name === 'native' && child.status === 2))
    return { ...measurement, status: 'failed', reason: relative(child.error?.message ||
      child.stderr?.slice(-500) || child.stdout?.slice(-500) || 'Tool exited without a report') };
  const data = await adapter.output(context, child.stdout.trim() ? JSON.parse(child.stdout) : null);
  const checked = inspect(name, data, spec.inputs, spec.version);
  const normalized = JSON.parse(relative(JSON.stringify(data)));
  const machineSha256 = digest(normalized);
  return { ...measurement, ...checked, status: outcome(checked), machineSha256, data: normalized };
}

export async function analyze(root) {
  const capture = reopen(root);
  const analyses = [], reports = {};
  for (const trial of capture.trials) {
    const arms = {};
    for (const name of Object.keys(tools)) {
      const { data, ...record } = await execute(root, trial, capture, name);
      if (data) reports[record.runId + '/' + name] = data;
      arms[name] = record;
    }
    equalInputs(arms.meta, arms.memory);
    analyses.push(arms);
  }
  const machine = join(root, 'reports.json.gz');
  writeFileSync(machine, gzipSync(JSON.stringify(reports)), { flag: 'wx' });
  const analysis = { captureHash: hash(join(root, 'capture.json')), machineHash: hash(machine), analyses };
  seal(root, 'analysis', analysis);
  return { status: analyses.some(group => Object.values(group).some(a => a.status === 'failed')) ? 'failed' : 'completed',
    directory: root, trials: analyses.length };
}

// For scoring and compact offline verification, independently rederive every
// input choice from the sealed capture and check what each engine reported.
export function review(root, capture) {
  const analysis = unseal(root, 'analysis');
  assert.equal(analysis.captureHash, hash(join(root, 'capture.json')));
  const path = join(root, 'reports.json.gz');
  assert.equal(hash(path), analysis.machineHash);
  const reports = JSON.parse(gunzipSync(readFileSync(path), { maxOutputLength: 64 * 1024 ** 2 }));
  assert.equal(analysis.analyses.length, capture.trials.length);
  for (const [i, arms] of analysis.analyses.entries()) {
    assert.deepEqual(Object.keys(arms), Object.keys(tools));
    equalInputs(arms.meta, arms.memory);
    for (const [name, record] of Object.entries(arms)) {
      const spec = describe(name, capture.trials[i], capture);
      for (const [key, value] of Object.entries(spec)) assert.deepEqual(record[key], value, 'Different ' + key);
      const data = reports[record.runId + '/' + name];
      if (reason(spec)) {
        assert.equal(record.status, 'unsupported');
        assert.equal(record.reason, reason(spec));
        assert.equal(record.count, null);
        assert.ok(!data);
      } else if (record.status === 'failed') {
        assert.equal(record.count, null);
        assert.ok(!data);
      } else {
        assert.equal(digest(data), record.machineSha256);
        const check = inspect(name, data, spec.inputs, spec.version);
        assert.equal(check.count, record.count);
        assert.equal(check.completion, record.completion);
        assert.equal(record.status, outcome(check));
      }
    }
  }
  return { analysis, reports };
}
