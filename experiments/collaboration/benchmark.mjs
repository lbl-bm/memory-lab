import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../src/heap-identity.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchReversePaths } from '../../src/reverse-paths.mjs';
import { inspectFindings } from '../../src/ownership-cut.mjs';

import { cli, size, json, here, save, parent } from './harness.mjs';
const [spec] = json(join(here, 'cases.json'));
const pending = process.argv.includes('--pending-export');
const extra = pending ? ['--pending-export'] : [];
const dir = mkdtempSync(join(parent, pending ? 'pending-export-' : 'shared-doc-'));
function checkSource(arm) {
  const module = arm === 'before' ? 'y-tiptap-before' : '@tiptap/y-tiptap';
  const path = fileURLToPath(import.meta.resolve(module));
  const map = json(path + '.map');
  const source = map.sourcesContent[map.sources.findIndex(s => s.endsWith('/plugins/undo-plugin.js'))];
  const blob = createHash('sha1').update('blob ' + Buffer.byteLength(source) + '\0').update(source).digest('hex');
  assert.equal(blob, spec[arm].sourceBlob);
  return { blob, bindingSha256: sha256(readFileSync(path)) };
}

function scorePaths(folder, rows) {
  if (!rows.some(row => row.managerAlive && row.editorAlive)) return [];
  const heap = json(join(folder, 'followup-3.heapsnapshot'));
  const index = buildIncomingIndex(heap);
  return rows.filter(r => r.managerAlive && r.editorAlive).map(r => {
    const result = searchReversePaths(index, r.editorId, { rootIds: [r.managerId], edgePolicy: 'exclude-weak',
      maxDepth: 20, maxNodes: 30000, maxEdges: 100000 });
    return { cycle: r.cycle, outcome: result.outcome, edges: result.path?.edges.map(e =>
      [e.source.id, e.type, e.nameOrIndex, e.target.id]) };
  });
}

function count(rows) {
  return { managers: rows.filter(r => r.managerAlive).length, editors: rows.filter(r => r.editorAlive).length };
}

function evaluate(arm, folder, original, meta, experiment, withheld, mistimed) {
  const oracle = json(join(folder, 'oracle.json')), intervention = json(join(folder, 'intervention.json'));
  const verified = checkSource(arm);
  assert.equal(oracle.bindingSha256, verified.bindingSha256);
  const rows = oracle.followup;
  const natural = json(join(folder, 'without-probe.json'));
  const outcome = data => data.map(r => [r.before, r.open, r.closed, r.managerAlive, r.editorAlive]);
  assert.deepEqual(outcome(natural.followup), outcome(rows), 'Probe or snapshot effects changed the observed outcome');
  const base = json(original.data.resultPath), enhanced = json(experiment.data.resultPath);
  assert.deepEqual(enhanced.groups, base.groups);
  assert.equal(enhanced.candidateGroupCount, base.candidateGroupCount);
  assert.equal(meta.data.inputsMatchAfterAnalysis, true);
  const sidecar = json(join(folder, 'owners.json'));
  const snapshots = json(join(folder, 'series.json')).points.map(p => sha256(readFileSync(join(folder, p.path))));
  assert.deepEqual(snapshots, sidecar.checkpoints.map(p => p.sha256));
  assert.equal(meta.data.inputSnapshots[0].sha256, snapshots[0]);
  assert.equal(meta.data.inputSnapshots[2].sha256, snapshots.at(-1));
  const all = base.groups.flatMap(g => g.instances);
  const sampled = all.map(i => i.nodeId), paths = new Set(all.flatMap(i =>
    (i.path?.path ?? i.path?.witnessPath)?.nodes.map(n => n.id) ?? []));
  const selected = enhanced.ownership.findings.flatMap(f => f.rows.map(r => r.followup.nodeId));
  const wrong = json(mistimed.data.resultPath).ownership.findings.flatMap(f => f.rows);
  const bad = wrong.map(r => r.followup.nodeId);
  const ids = key => rows.map(row => row[key]).filter(Boolean);
  const hits = (array, expected) => new Set(array.filter(id => expected.includes(id))).size;
  const hitCounts = list => ({ managers: hits(list, ids('managerId')), editors: hits(list, ids('editorId')), sharedHistories: hits(list, ids('historyId')) });
  const corroborated = list => hitCounts(list.filter(r => r.siblingRelease?.length).map(r => r.followup.nodeId));
  const details = { witnesses: enhanced.ownership.findings, managerToEditor: scorePaths(folder, rows),
    observer: sidecar.checkpoints.at(-1).observation, intervention, oracle };
  const predicted = new Map(details.witnesses.flatMap(f => f.rows.map(r => [r.registration, r.followup.nodeId])));
  const released = new Set();
  const sequence = intervention.steps.map(step => {
    const expected = predicted.get(step.detached);
    released.add(expected);
    const affected = step.observed.filter(row => !row.managerAlive).map(row => row.managerId);
    return { registration: step.detached, expected, affected, listeners: step.destroyListeners,
      matches: affected.length === released.size && affected.every(id => released.has(id)) &&
        step.observed.every(row => row.managerAlive === row.editorAlive) };
  });
  save(join(folder, 'details.json'), details);
  const analysis = r => ({ wallMs: r.wallMs, status: r.data.status, exit: r.exit, stdoutBytes: r.stdoutBytes,
    full: size(r.data.resultPath ?? r.data.candidateFile) });
  const first = json(experiment.data.firstEvidencePath);
  const task = pending && intervention.export;
  const predictions = pending ? json(join(folder, 'predictions.json')) : [];
  if (task) assert.equal(natural.export.output, task.output);
  return {
    arm, ...verified, node: oracle.node, captureMs: Math.round(oracle.captureMs), snapshots,
    pendingExport: task ? {
      predictions, beforeCompletion: count(task.beforeCompletion), afterCompletion: count(task.afterCompletion),
      identityChecks: predictions.map(({ receiverId, conditional }) => {
        const alive = rows => rows.find(r => r.managerId === receiverId)?.managerAlive;
        const step = intervention.steps.find(s => predicted.get(s.detached) === receiverId);
        return { receiverId, prediction: conditional?.result, atRemoval: alive(step.observed),
          whilePending: alive(task.beforeCompletion), completed: alive(task.afterCompletion) };
      }),
      output: task.output, noProbeWithoutCutsAfterCompletion: count(natural.export.afterCompletion)
    } : undefined,
    upstreamOracle: { closeDelta: rows.map(r => r.closed - r.before), followup: count(rows),
      sham: count(intervention.sham), afterCut: count(intervention.after), cuts: intervention.detached,
      remainingDestroyListeners: intervention.remainingDestroyListeners, reuse: [oracle.reuse, intervention.reuse],
      sequence, reconnect: intervention.reopen, noProbe: { ...count(natural.followup), behaviorMatched: true, ...natural.reopen } },
    baseline: { ...analysis(original), totalFamilies: base.candidateGroupCount, displayed: base.groups.length,
      sampled: hitCounts(sampled), onDisplayedPaths: hitCounts([...paths]), markdown: size(original.data.markdownPath) },
    memlab: { ...analysis(meta), version: meta.data.engine.version, input: meta.data.inputSnapshots,
      candidates: meta.data.candidateCount, hits: meta.data.candidateCount ? 'inspect returned traces' : 0 },
    ownership: { ...analysis(experiment), first: size(experiment.data.firstEvidencePath), assessment: first,
      selected: hitCounts(selected), unexpectedReceivers: selected.filter(id => !ids('managerId').includes(id)),
      tiesToEditors: details.managerToEditor.map(r => r.outcome), withheld: withheld.data.ownership,
      falseDeadlineReplay: hitCounts(bad),
      postHocSiblingFilter: { real: corroborated(details.witnesses.flatMap(f => f.rows)),
        wrongDeadline: corroborated(wrong), releaseStackWithheld: corroborated(wrong.map(r => ({ ...r, siblingRelease: null }))) } },
  };
}

async function run(arm) {
  const folder = join(dir, arm);
  mkdirSync(folder);
  const child = fork(join(here, 'capture.mjs'), [arm, folder, ...extra], {
    cwd: here, execArgv: ['--expose-gc', '--enable-source-maps'], env: { TZ: 'UTC' } });
  const exited = once(child, 'exit');
  try {
    const [msg] = await Promise.race([once(child, 'message'), exited]);
    if (!msg?.ready) throw Error('Capture did not complete for ' + arm);
    const common = ['candidates', '--series', join(folder, 'series.json'), '--output', folder];
    const original = cli(...common);
    const meta = cli('analyze', '--run', folder, '--final-phase', 'followup');
    const owners = join(folder, 'owners.json');
    const experiment = cli(...common, '--ownership', owners);
    const reports = json(experiment.data.resultPath).ownership.findings;
    if (pending) {
      const bytes = readFileSync(join(folder, 'followup-3.heapsnapshot'));
      assert.equal(sha256(bytes), json(owners).checkpoints.at(-1).sha256);
      const index = buildIncomingIndex(JSON.parse(bytes));
      save(join(folder, 'predictions.json'), inspectFindings(index, json(join(folder, 'series.json')).rootIds, reports));
    }
    child.send(reports.flatMap(f => f.rows.map(r => r.registration)));
    const [code] = await exited;
    assert.equal(code, 0);
    const withheld = join(folder, 'withheld.json');
    save(withheld, { ...json(owners), authority: 'unknown' });
    const without = cli(...common, '--ownership', withheld);
    assert.equal(without.data.ownership.reason, 'missing-contract');
    const mistaken = json(owners), mistimed = join(folder, 'wrong-deadline.json');
    mistaken.statement = 'Deliberately false counterfactual: all document histories end with their views.';
    for (const { observation } of mistaken.checkpoints.slice(-2)) {
      const editors = observation.scopes.filter(s => s.kind === 'editor');
      observation.scopes.filter(s => s.kind === 'document').forEach((s, i) => {
        s.release = 'at-end'; s.end = editors[i].end;
      });
    }
    save(mistimed, mistaken);
    const wrong = cli(...common, '--ownership', mistimed);
    const replay = spawnSync(process.execPath, ['--expose-gc', join(here, 'capture.mjs'), arm, folder, '--without-probe', ...extra],
      { cwd: here, env: { TZ: 'UTC' }, timeout: 30000, encoding: 'utf8' });
    assert.equal(replay.status, 0, replay.stderr);
    const summary = evaluate(arm, folder, original, meta, experiment, without, wrong);
    save(join(folder, 'summary.json'), summary);
    console.log(JSON.stringify({ arm, summary: join(folder, 'summary.json'), signal: summary.ownership.assessment.counts,
      retained: summary.upstreamOracle.followup, first: summary.ownership.assessment.firstEvidence }));
    return summary;
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill();
  }
}

console.log(dir);
const before = await run('before'), fixed = await run('fixed');
const beforeDetails = json(join(dir, 'before/details.json')), fixedDetails = json(join(dir, 'fixed/details.json'));
const result = { case: spec.id, calibration: true, encoding: 'o200k_base', agentCalls: null, before, fixed,
  variant: pending ? 'controlled-pending-export' : undefined,
  witnesses: beforeDetails.witnesses, evaluatedEditorPaths: beforeDetails.managerToEditor,
  fixedUnsubscribe: fixedDetails.observer.registrations.filter(r => r.event === 'destroy' && r.removed),
  controlIds: { before: beforeDetails.oracle.followup, fixed: fixedDetails.oracle.followup } };
save(join(dir, 'results.json'), result);
console.log('Results ' + join(dir, 'results.json'));
