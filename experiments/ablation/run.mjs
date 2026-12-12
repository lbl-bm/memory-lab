import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { project } from './graph.mjs';
import { decide, publicView } from './policy.mjs';
import { printScore, score } from './score.mjs';
import { audit } from './audit.mjs';

const digest = b => createHash('sha256').update(b).digest('hex');
const encode = r => JSON.stringify(r) + '\n';
const save = (file, data) => writeFileSync(file, encode(data), { flag: 'wx' });
const root = resolve('runs');
const extra = process.argv.slice(2);
if (extra.length && (extra.length !== 1 || extra[0] !== '--next')) throw Error('Expected no arguments or --next');
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'paired-'));
console.log(out);

async function trial(kind, arm) {
  const folder = join(out, kind + '-' + arm);
  mkdirSync(folder);
  const history = {}, stages = {}, seals = {};
  await new Promise((done, fail) => {
    const child = fork(new URL('./capture.mjs', import.meta.url), [kind, arm, folder, ...extra], {
      execArgv: ['--expose-gc', '--enable-source-maps'], env: { TZ: 'UTC' }
    });
    child.on('error', fail);
    child.on('exit', code => code === 0 ? done() : fail(Error(kind + ' ' + arm + ' capture exit ' + code)));
    child.on('message', ({ phase, rows }) => {
      try {
        const heap = readFileSync(join(folder, phase + '.heapsnapshot'));
        const facts = project(JSON.parse(heap), rows);
        history[phase] = publicView(facts);
        const decision = decide(history);
        const challenge = kind === 'cut-first' && phase === 'L' && decision.retained.length === 1
          ? decision.retained : [];
        const order = [...decision.probe, ...challenge];
        const prediction = { phase, sha256: digest(heap), bytes: heap.length, rows, facts, decision, challenge, order };
        save(join(folder, 'prediction-' + phase + '.json'), prediction);
        stages[phase] = prediction;
        seals[phase] = digest(encode(prediction));
        console.log(kind, arm, phase, 'observed', facts.length, 'probe', decision.probe, 'alternate', decision.retained);
        child.send(order);
      } catch (e) {
        child.kill();
        fail(e);
      }
    });
  });
  const oracle = JSON.parse(readFileSync(join(folder, 'oracle.json')));
  const result = { kind, arm, stages, seals, oracle };
  save(join(folder, 'result.json'), result);
  return result;
}

const record = { node: process.version, policy: digest(readFileSync(new URL('./policy.mjs', import.meta.url))),
  plan: digest(readFileSync(new URL('./PLAN.md', import.meta.url))), trials: [] };
if (extra.length) record.supplement = digest(readFileSync(new URL('./FALSIFICATION.md', import.meta.url)));
const workloads = ['document', 'slot', 'provider', 'export-first', 'cut-first'];
for (const kind of workloads.filter(k => k !== 'provider' || !extra.length))
  for (const arm of ['before', 'fixed']) record.trials.push(await trial(kind, arm));
const file = join(out, 'results.json');
save(file, record);
console.log('record', file);
console.log('reprojected and traced', audit(out));
save(join(out, 'summary.json'), score(record));
printScore(record);
