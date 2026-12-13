import assert from 'node:assert/strict';
import { resolveCaptureInputs, sameInputHashes, integrityVersion } from '../capture-evidence.mjs';

const phases = ['baseline', 'target', 'followup'];

export function validateManifest(m) {
  assert.deepEqual(Object.keys(m).sort(), ['evidence', 'gc', 'phases', 'scenario', 'schemaVersion', 'seed', 'settleMs', 'variants']);
  assert.equal(m.schemaVersion, '1.0.0');
  assert.equal(m.scenario, 'shared-queue');
  assert.deepEqual(m.variants, ['retain', 'release-one', 'clear-all']);
  assert.deepEqual(m.phases, phases);
  for (const [value, min, max] of [[m.seed, 0, 0xffffffff], [m.settleMs, 0, 1000], [m.gc, 1, 5]]) {
    assert.ok(Number.isSafeInteger(value) && value >= min && value <= max, 'Invalid seed, settle time or GC count');
  }
  assert.equal(m.evidence, 'off', 'Both adapters require evidence off');
}

// Reopen files at every adapter boundary. The fixture owns the temporary directory.
export async function verifyCapture(dir, artifacts) {
  assert.deepEqual(artifacts.map(a => a.phase), phases, 'Missing or reordered phase');
  for (const a of artifacts) assert.equal(a.path, a.phase + '.heapsnapshot');
  assert.equal(new Set(artifacts.map(a => a.sha256)).size, phases.length, 'Reused snapshot');
  const report = { snapshotIntegrity: integrityVersion, artifacts };
  const result = await resolveCaptureInputs(dir, report, 'followup');
  assert.deepEqual(result.missing, [], 'Snapshot missing or hash mismatch');
  return result;
}

export function assertPaired(expected, actual) {
  assert.equal(expected.evidence, 'off', 'Unsupported evidence');
  assert.deepEqual(actual, expected, 'Capture, phases or evidence differ between adapters');
  assert.deepEqual(actual.hashes.map(h => h.phase), phases);
  assert.ok(sameInputHashes(actual.hashes, expected.hashes));
}

// This synthetic fixture creates exactly one request after baseline. Its V8 ID
// is meaningful only within that capture. Never infer survival from size alone.
export function score(ids, peerHealthy, responseOK, referenceRetained) {
  const [base, target, followup] = ids;
  const known = ids.length === 3 && ids.every(Array.isArray) && base.length === 0 && target.length === 1 &&
    Number.isSafeInteger(target[0]) && target[0] > 0 &&
    (followup.length === 0 || (followup.length === 1 && followup[0] === target[0]));
  const released = known ? followup.length === 0 : null;
  const checked = typeof peerHealthy === 'boolean' && typeof responseOK === 'boolean';
  const safeRepair = referenceRetained === true && known && checked ? released && peerHealthy && responseOK : null;
  return { released, peerHealthy, responseOK, safeRepair };
}
