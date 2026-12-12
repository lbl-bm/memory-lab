// Run only AFTER ranking, with recorded or freshly generated summary files.
// This scores known calibrations. It must never be imported into the ranker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const paths = process.argv.slice(2).filter(a => a !== '--');
const defaults = ['results.json', 'slot-results.json', 'export-results.json', 'cut-results.json'];
if (paths.length) assert.equal(paths.length, 4, 'Pass shared, singleton and export run folders plus the cuts JSON');
const [doc, slots, task, cuts] = defaults.map((file, i) => JSON.parse(readFileSync(paths.length
  ? i < 3 ? join(paths[i], 'results.json') : paths[i]
  : fileURLToPath(new URL(file, import.meta.url)))));
const count = (value, n) => assert.deepEqual(value, { managers: n, editors: n });
const unique = list => [...new Set(list)].sort((a, b) => a - b);

for (const arm of ['before', 'fixed']) {
  const old = arm === 'before';
  for (const [i, run] of [doc, slots].entries()) {
    const result = run[arm], graph = cuts.runs[i][arm];
    assert.equal(result.snapshots.at(-1), graph.followupSha256);
    assert.equal(result.memlab.input[0].sha256, result.snapshots[0]);
    assert.equal(result.memlab.input[2].sha256, result.snapshots.at(-1));
    assert.equal(result.memlab.status, 'completed');
    assert.equal(result.ownership.assessment.firstEvidence?.priority, old ? 1 : undefined);
    if (!old) assert.equal(graph.owners.length, 0);
  }
  for (const run of [doc, task]) {
    const { upstreamOracle: evidence, ownership } = run[arm];
    assert.deepEqual(evidence.closeDelta, old ? [1, 1, 1] : [0, 0, 0]);
    assert.deepEqual(evidence.followup, evidence.sham);
    count(evidence.followup, old ? 3 : run === task ? 1 : 0);
    count(evidence.afterCut, run === task ? 1 : 0);
    assert.equal(evidence.remainingDestroyListeners, 3);
    assert.equal(evidence.noProbe.behaviorMatched, true);
    assert.ok(evidence.reuse.every(r => r.liveHistories === 3 && r.roundTrip));
    assert.ok(evidence.reconnect.delayedTwoWaySync && evidence.reconnect.editorReopenedAndReplicated);
    assert.equal(ownership.selected.managers, old ? 3 : 0);
    assert.equal(ownership.selected.sharedHistories, 0);
    assert.deepEqual(ownership.unexpectedReceivers, []);
    assert.equal(ownership.withheld.status, 'unknown');
    assert.equal(ownership.falseDeadlineReplay.sharedHistories, 3);
    assert.equal(ownership.assessment.firstEvidence?.priority, old ? 1 : undefined);
  }
  const sl = slots[arm];
  assert.equal(sl.ownership.livePeerFlagged, false);
  assert.ok(sl.noProbeMatched && sl.oracle.peerEditable && sl.oracle.replacementEditable);
  assert.ok(sl.oracle.returns.every(batch => batch.at(-1).link === old && batch.at(-1).element === old));
  assert.deepEqual(sl.oracle.sham, sl.oracle.followup);
  assert.ok(sl.oracle.replaced.every(row => !row.extension && !row.element));
  const predicted = cuts.runs[0][arm]['wrong-deadline'];
  assert.deepEqual(unique(predicted.filter(r => r.conditional.result === 'alternate-without-pairs').map(r => r.receiverId)),
    unique(doc.controlIds[arm].map(r => r.historyId)));
  const delayed = task[arm].pendingExport;
  count(delayed.beforeCompletion, 1);
  count(delayed.afterCompletion, 0);
  count(delayed.noProbeWithoutCutsAfterCompletion, old ? 3 : 0);
  assert.ok(delayed.output.includes('edit-1') && delayed.output.includes('edit-2') && !delayed.output.includes('edit-3'));
}

assert.equal(doc.before.upstreamOracle.sequence.length, 3);
assert.ok(doc.before.upstreamOracle.sequence.every(r => r.matches));
assert.equal(doc.evaluatedEditorPaths.length, 3);
assert.ok(doc.evaluatedEditorPaths.every(r => r.outcome === 'path-found'));
assert.equal(doc.fixedUnsubscribe.length, 3);
assert.equal(slots.before.ownership.matchesLatest, true);
assert.equal(slots.before.extensionToElement.outcome, 'path-found');
assert.equal(cuts.runs[1].before.owners[0].result, 'disconnected');
const old = cuts.runs[0].before.owners;
assert.deepEqual(unique(old.map(r => r.receiverId)), unique(doc.controlIds.before.map(r => r.managerId)));
assert.ok(old.every(r => r.result === 'alternate-path' && r.conditional.result === 'disconnected'));
const checks = task.before.pendingExport.identityChecks;
assert.equal(checks.length, 3);
for (const [i, row] of task.controlIds.before.entries()) {
  const entry = checks.find(r => r.receiverId === row.managerId);
  assert.equal(entry.prediction, i === 1 ? 'alternate-without-pairs' : 'disconnected');
  assert.equal(entry.atRemoval, i === 1);
  assert.equal(entry.whilePending, i === 1);
  assert.equal(entry.completed, false);
}
console.log('Verified paired outcomes, identities, reuse, cut predictions and the delayed export. Public calibration only.');
