import { createServer } from 'node:http';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { run } from '../src/runner.mjs';
import { hash, repoInfo, validateConfig } from '../src/config.mjs';
import { runExperiment } from '../src/experiment/command.mjs';
import { validate, verify } from './protocol.mjs';

const [target, manifest, chrome] = process.argv.slice(2);
const m = JSON.parse(await readFile(manifest, 'utf8'));
validate(m);
const { sha, trackedDirty, pnpmLockfileSha256 } = repoInfo('.');
const dir = resolve(m.outRoot);
await mkdir(dir, { recursive: true });
const output = join(await mkdtemp(join(dir, target + '-')), 'result.json');
const result = {
  schema: 1, target, started: new Date().toISOString(), sha, trackedDirty, pnpmLockfileSha256,
  output, platform: process.platform, status: 'failed', trials: [],
};
const start = performance.now();
const elapsed = since => Math.round(performance.now() - since);

async function spa() {
  result.config = m;
  const editor = await readFile('windows/editor.mjs');
  const observer = await readFile('src/resource-observer.mjs');
  result.sources = { editor: hash(editor), observer: hash(observer), scenario: hash(await readFile('windows/scenario.mjs')) };
  result.scope = {
    kind: 'known calibration', census: 'WeakRef on declared instances including warmup',
    retainingPath: 'not run; listener registration only',
    sourceLocation: 'probe on: instrumented caller in windows/editor.mjs; off: not run',
    metaMemLab: 'not run (all capabilities); no snapshots',
    memsafe: { status: 'off', responsibilityDeclarations: null, scoringAnswers: null,
      reason: 'unverifiable without independent cleanup ownership and answer key' },
    sdk: 'not run; independent acceptance required',
  };
  const temp = await mkdtemp(join(tmpdir(), 'lab-spa-'));
  const server = createServer((req, res) => {
    if (req.url === '/editor.mjs' || req.url === '/observer.mjs') {
      res.setHeader('Content-Type', 'text/javascript');
      return res.end(req.url === '/editor.mjs' ? editor : observer);
    }
    if (req.url !== '/') return res.writeHead(404).end();
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><link rel="icon" href="data:,"><button id="open">Open</button>' +
      '<button id="edit">Edit</button><button id="close">Close</button><output></output>' +
      '<script>globalThis.settings=' + JSON.stringify(settings) + '</script><script type="module" src="/editor.mjs"></script>');
  });
  let settings;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const config = validateConfig({
      url: 'http://127.0.0.1:' + server.address().port, browserExecutable: chrome,
      scenario: 'windows/scenario.mjs', outRoot: temp,
      warmupCycles: m.warmupCycles, cycles: m.cycles, settleMs: m.settleMs,
    });
    config.timeoutMs = m.actionTimeoutMs;
    for (let repeat = 1; repeat <= m.repeats; repeat++) {
      for (const cleanup of [false, true]) for (const probe of m.probes) {
        settings = { cleanup, probe, steps: m.steps, gc: m.gc };
        const trial = { repeat, cleanup, probe, passed: false, residualIds: null };
        result.trials.push(trial);
        const since = performance.now();
        const report = await run(config);
        trial.ms = elapsed(since);
        trial.chrome = report.browser?.version;
        trial.runId = report.runId;
        trial.runner = report.tool?.runnerSha256;
        trial.phase = report.progress?.stage;
        trial.behavior = report.observations.filter(o => o.phase !== 'followup' && o.phase !== 'back');
        if (report.status !== 'completed') throw Error(report.errors.map(e => e.message).join(' / '));
        if (trial.chrome !== m.chrome || report.scenario.moduleSha256 !== result.sources.scenario)
          throw Error('Runtime or scenario drift');
        trial.facts = report.observations.at(-1).state;
        trial.residualIds = verify(trial.facts, m, probe, cleanup);
        if (trial.ms > m.trialBudgetMs) throw Error('Trial exceeded acceptance budget');
        trial.passed = true;
        console.log(repeat, { cleanup, probe, residualIds: trial.residualIds, ms: trial.ms });
      }
    }
  } finally {
    if (server.listening) await new Promise(done => { server.close(done); server.closeAllConnections(); });
    await rm(temp, { recursive: true, maxRetries: 3 });
  }
}

try {
  if (target === 'spa' && chrome) {
    await spa();
    result.status = 'completed';
  } else if (target === 'node') {
    const report = await runExperiment(['run', '--manifest', 'examples/controlled-node.json']);
    Object.assign(result, report, { scope: 'controlled Node; Memory Lab census and Meta MemLab candidates only; paths and source not run' });
  } else throw Error('Expected spa with Chrome or node');
} catch (error) {
  result.reason = error.message;
  console.error(error.message);
} finally {
  result.ms = elapsed(start);
  await writeFile(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(output);
  if (result.status !== 'completed') process.exitCode = 1;
}
