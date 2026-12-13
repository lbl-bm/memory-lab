import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../heap-identity.mjs';
import { censusObjects } from '../snapshot-growth.mjs';
import { assertPaired, score, validateManifest, verifyCapture } from './protocol.mjs';

const fixture = fileURLToPath(new URL('fixture.mjs', import.meta.url));
const worker = fileURLToPath(new URL('../memlab-worker.mjs', import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));

function execute(dir, script, args, input) {
  const child = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=512', script, ...args], {
    cwd: dir, env: { TZ: 'UTC', HOME: dir, CI: '1', NO_COLOR: '1' }, input, encoding: 'utf8', timeout: 90000
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error('Experiment child failed: ' + (child.signal ?? child.status));
  return child.stdout;
}

async function trial(m, variant, referenceRetained, metaVersion) {
  const dir = mkdtempSync(join(tmpdir(), 'memory-lab-'));
  try {
    const runId = randomUUID();
    const { seed, gc, settleMs, evidence } = m;
    const capture = JSON.parse(execute(dir, fixture, [], JSON.stringify({ seed, gc, settleMs, variant })));
    const open = async () => {
      const { snapshots, hashes } = await verifyCapture(dir, capture.artifacts);
      return { paths: m.phases.map(phase => snapshots[phase]), input: { runId, evidence, hashes } };
    };
    const census = await open();
    const groups = census.paths.map(path => censusObjects(read(path)));
    const meta = await open();
    assertPaired(census.input, meta.input);

    // The existing MemLab adapter accepts a triplet. Native candidates requires
    // three completed returns and is deliberately absent from this experiment.
    let memlab = { status: 'unsupported', candidateCount: null };
    if (metaVersion) {
      try {
        execute(dir, worker, [...meta.paths, dir]);
        const candidates = read(join(dir, 'candidates.json'));
        if (!Array.isArray(candidates)) throw Error('Invalid MemLab result');
        memlab = { status: 'completed', candidateCount: candidates.length };
      } catch (error) {
        memlab = { status: 'failed', candidateCount: null, reason: error.message };
      }
    }
    assertPaired(census.input, (await open()).input);

    // Scoring happens after both readers. No target name or expected result is
    // passed as a filter. The peer must actually advance after the cleanup.
    const ids = groups.map(g => g.get('["object","QueueRequest"]')?.exampleNodeIds ?? []);
    const peerHealthy = capture.before === seed + 1 && Object.hasOwn(capture, 'after')
      ? capture.after === seed + 2 : null;
    const responseOK = Object.hasOwn(capture, 'response') ? capture.response === seed : null;
    const result = score(ids, peerHealthy, responseOK, referenceRetained);
    return { variant, input: census.input, requestIds: ids, memlab, ...result };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function runExperiment(args) {
  if (args.length !== 3 || args[0] !== 'run' || args[1] !== '--manifest' || !args[2]) {
    throw Error('Expected experiment run --manifest <file>');
  }
  const bytes = readFileSync(args[2]);
  const manifest = JSON.parse(bytes);
  validateManifest(manifest);
  let metaVersion = null;
  try {
    metaVersion = read(createRequire(import.meta.url).resolve('memlab/package.json')).version;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
  }
  const fixtureSha256 = sha256(readFileSync(fixture));
  const trials = [];
  for (const variant of manifest.variants) {
    const reference = trials[0];
    const retained = reference?.released === false && reference.peerHealthy && reference.responseOK;
    trials.push(await trial(manifest, variant, retained, metaVersion));
  }
  if (sha256(readFileSync(fixture)) !== fixtureSha256) throw Error('Fixture changed during experiment');
  const [original, fixed, broken] = trials;
  const controlsPass = original.released === false && original.peerHealthy && original.responseOK &&
    fixed.safeRepair === true && broken.released === true && broken.responseOK &&
    broken.peerHealthy === false && broken.safeRepair === false;
  const complete = controlsPass && trials.every(t => t.memlab.status === 'completed');
  return { schemaVersion: manifest.schemaVersion, status: complete ? 'completed' : 'incomplete',
    manifest, manifestSha256: sha256(bytes), fixtureSha256,
    runtime: { node: process.versions.node, v8: process.versions.v8, timezone: 'UTC', memlab: metaVersion }, controlsPass, trials };
}
