import { readFileSync } from 'node:fs';
import { decide, publicView, manualPolicy, deadline, policies } from './policy.mjs';

const methods = [...policies, 'paired', 'no-opening'];
const gone = x => !x.receiver && !x.victim;
const present = x => x.receiver && x.victim;
const phases = t => Object.keys(t.stages).filter(p => p !== 'O');
const scopeAt = (t, token) => t.oracle.phases.O.ledger.find(r => r.token === token)?.scope;
const expired = (scope, phase) => scope === 'a' || scope === 'b' && phase !== 'S';
const exact = (t, p, r) => {
  const scope = scopeAt(t, r.token);
  return t.arm === 'before' && expired(scope, p) && t.oracle.subjects[scope]?.receiver === r.receiver;
};

function sites(items) {
  const files = new Map();
  for (const { fact } of items) for (const frame of fact.frames) {
    const hit = /([^()\s]+):(\d+):\d+\)?$/.exec(frame);
    if (!hit) continue;
    if (!files.has(hit[1])) files.set(hit[1], new Set());
    files.get(hit[1]).add(Number(hit[2]));
  }
  return [...files].map(([file, set]) => {
    const lines = [...set].sort((a, b) => a - b);
    return { file, lines, span: lines.at(-1) - lines[0] + 1 };
  });
}

// Score only after capture. An early alert on a live B is a false positive,
// even if that registration later expires. Never count retries as new wins.
function alerts(t, method) {
  const decisions = [], history = {}, ledger = t.oracle.phases.O.ledger;
  if (method !== 'no-opening') history.O = publicView(t.stages.O.facts);
  const tags = manualPolicy(ledger, method);
  for (const p of phases(t)) {
    const facts = t.stages[p].facts;
    history[p] = publicView(facts);
    const ids = policies.includes(method)
      ? deadline(facts, tags, p === 'N' ? 'L' : p) : decide(history).probe;
    for (const token of ids) {
      const fact = facts.find(r => r.token === token);
      decisions.push({ id: [t.kind, t.arm, token].join('/'), incident: t.kind + '/' + scopeAt(t, token),
        phase: p, fact, correct: exact(t, p, fact) });
    }
  }
  return decisions;
}

function summarize(trials, method) {
  const all = trials.flatMap(t => alerts(t, method));
  const unique = [...new Map([...all].reverse().map(a => [a.id, a])).values()].reverse();
  const hits = new Set(unique.filter(a => a.correct).map(a => a.incident));
  const positives = trials.filter(t => t.arm === 'before').flatMap(t => [t.kind + '/a', t.kind + '/b']);
  const locations = sites(unique);
  return { method, candidates: unique.length, hits: hits.size, falsePositives: unique.filter(a => !a.correct).length,
    missed: positives.filter(id => !hits.has(id)), alertsIncludingRepeats: all.length,
    everCorrect: new Set(all.filter(a => a.correct).map(a => a.incident)).size,
    sourceLines: locations.reduce((n, r) => n + r.lines.length, 0), locations,
    first: unique.map(({ id, phase, correct }) => ({ id, phase, correct })) };
}

function matrix(trials) {
  const rows = [];
  for (const t of trials.filter(t => t.arm === 'before')) {
    const fixed = trials.find(r => r.kind === t.kind && r.arm === 'fixed');
    for (const p of phases(t)) {
      const scope = p === 'S' ? 'a' : 'b';
      const obs = t.oracle.phases[p], current = t.stages[p];
      const facts = current.facts.filter(r => r.receiver === t.oracle.subjects[scope].receiver);
      const f = facts.length === 1 ? facts[0] : null;
      const { probe, retained } = current.decision;
      const prediction = !f ? 'no-unique-edge' : probe.includes(f.token) ? 'release' :
        retained.includes(f.token) ? 'retained' : 'unknown';
      const state = o => [o.receiver, o.victim].map(Number).join('');
      rows.push({ kind: t.kind, phase: p, scope, prediction, proposed: probe.includes(f?.token),
        challenge: current.challenge.includes(f?.token), before: state(obs.before[scope]), sham: state(obs.sham[scope]),
        after: state(obs.after[scope]), fixed: state(fixed.oracle.phases[p].after[scope]),
        activePhysicalEdges: current.facts.length, source: f?.frames ?? [], token: f?.token ?? null,
        fixedEdges: fixed.stages[p].facts.filter(r => r.receiver === fixed.oracle.subjects[scope].receiver).length });
    }
  }
  return rows;
}

function healthy(t) {
  for (const [p, r] of Object.entries(t.oracle.phases)) {
    const expected = p === 'O' ? ['a', 'b'] : p === 'S' ? ['b'] : [];
    for (const c of [r.check, r.postCheck]) {
      if (JSON.stringify(c.live) !== JSON.stringify(expected)) return false;
      if (t.kind === 'provider' && (!c.awareness || !c.replication || c.attempts !== 0)) return false;
      if (t.kind === 'slot' && c.editable !== !!expected.length) return false;
      if (!['provider', 'slot'].includes(t.kind) && (!c.replication || !c.undoRedo)) return false;
      if (t.stages.N && ['N', 'X'].includes(p) && !c.unrelatedEditable) return false;
      if (t.stages.X && (c.exported !== (p === 'X') || c.exportPending !== ['L', 'N'].includes(p))) return false;
    }
    if (!expected.every(s => present(r.before[s]) && present(r.sham[s]) && present(r.after[s]))) return false;
  }
  return !t.stages.X || t.oracle.exportedCharacters > 0;
}

function intervention(t, fixed, p, token) {
  const current = t.stages[p], scope = scopeAt(t, token), obs = t.oracle.phases[p];
  const fact = current.facts.find(r => r.token === token);
  const step = obs.steps.find(s => s.token === token);
  const removed = step?.veto === null && step.active === false;
  const single = obs.steps.length === 1;
  const localized = exact(t, p, fact) && !!fact.frames.length;
  const held = present(obs.before[scope]) && present(obs.sham[scope]);
  const reclaimed = gone(obs.after[scope]) && gone(step.alive[scope]);
  const fixedObs = fixed.oracle.phases[p];
  const matched = fixed.stages.O.facts.filter(f => f.kind === fact.kind && f.op === fact.op &&
    f.receiver === fixed.oracle.subjects[scope]?.receiver);
  const release = matched.length === 1 && fixedObs.ledger.find(r => r.token === matched[0].token && !r.active)?.release;
  const clean = [fixedObs.before, fixedObs.sham, fixedObs.after].every(o => gone(o[scope]));
  const functional = healthy(t) && healthy(fixed);
  const unassisted = Object.values(fixed.oracle.phases).every(s => !s.steps.length);
  const challenge = current.challenge.includes(token);
  const admitted = !challenge && single && localized && held && removed && reclaimed && !!release?.length &&
    clean && functional && unassisted && current.decision.probe.includes(token);
  return { kind: t.kind, phase: p, token, scope, challenge, localized, held, removed,
    reclaimed, functional, fixedRelease: release || null, fixedReclaimed: clean, admitted };
}

export function score(record) {
  const primary = record.trials.filter(t => !t.stages.X);
  const extra = record.trials.filter(t => t.stages.X);
  const byMethod = rows => methods.map(method => summarize(rows, method));
  const interventions = [];
  for (const t of record.trials) {
    if (t.arm !== 'before') continue;
    const fixed = record.trials.find(r => r.kind === t.kind && r.arm === 'fixed');
    for (const p of phases(t)) for (const id of t.stages[p].order) interventions.push(intervention(t, fixed, p, id));
  }
  return { primary: byMethod(primary), exports: byMethod(extra), interventions, matrix: matrix(record.trials),
    healthy: record.trials.every(healthy),
    vetoes: record.trials.flatMap(t => Object.values(t.oracle.phases).flatMap(o => o.steps.filter(s => s.veto))) };
}

export function printScore(record) {
  const result = score(record);
  for (const group of ['primary', 'exports']) {
    console.log(group);
    console.table(result[group].map(({ method, candidates, hits, falsePositives, missed, sourceLines }) =>
      ({ method, candidates, hits, falsePositives, missed: missed.length, sourceLines })));
  }
  console.table(result.interventions.map(({ fixedRelease, ...rest }) => rest));
  console.log('functional checks', result.healthy, 'guard vetoes', result.vetoes.length);
}
if (import.meta.main) printScore(JSON.parse(readFileSync(process.argv[2] ?? new URL('./results.json', import.meta.url))));
