// A decision sees only public action phases, physical edge identities, source
// equality and counterfactual reachability. No owner tags or weak outcomes.
const other = 'alternate-without-pairs';
const gone = 'disconnected';

function same(a, b) {
  return a.token === b.token && a.group === b.group && a.holder === b.holder &&
    a.receiver === b.receiver && a.resource === b.resource;
}
const unique = (rows, predicate) => {
  const hits = rows.filter(predicate);
  return hits.length === 1 ? hits[0] : null;
};

export function decide(phases) {
  const O = phases.O, S = phases.S, now = Object.values(phases).at(-1);
  const empty = { pairs: [], probe: [], retained: [] };
  if (!O || !S || !now) return empty;
  const pairs = [];
  for (const a of S) {
    if (!a.group || a.result !== gone || unique(O, o => same(a, o))?.result !== other) continue;
    const b = unique(S, r => r.group === a.group && r.receiver !== a.receiver &&
      r.token !== a.token && r.result === other && unique(O, o => same(o, r))?.result === other);
    if (!b || !unique(S, r => r.group === b.group && r.result === gone)) continue;
    pairs.push([a.token, b.token]);
  }
  const probe = [], retained = [];
  for (const [first, peer] of pairs) {
    const token = now === S ? first : peer;
    const selected = unique(S, item => item.token === token);
    if (!selected) continue;
    const current = unique(now, item => same(item, selected));
    if (!current) continue;
    if (current.result === gone) probe.push(token);
    else if (current.result === other && now !== S) retained.push(token);
  }
  return { pairs, probe, retained };
}

// This comparator is deliberately separate. It reflects a supplied deadline,
// without the paired action experiment, and is not a run of the Meta CLI.
export const policies = ['full', 'partial', 'inverted', 'none'];
export function manualPolicy(ledger, policy) {
  return Object.fromEntries(ledger.flatMap(({ token, scope }) => {
    if (policy === 'none' || policy === 'partial' && scope !== 'b') return [];
    const end = policy === 'inverted' ? (scope === 'a' ? null : 'S') :
      scope === 'a' ? 'S' : scope === 'b' ? 'L' : null;
    return [[token, end]];
  }));
}
export function deadline(rows, tags, phase) {
  return rows.filter(r => tags[r.token] === 'S' || (tags[r.token] === 'L' && ['L', 'X'].includes(phase)))
    .map(r => r.token);
}
export function publicView(rows) {
  return rows.map(({ token, group, holder, receiver, resource, result }) =>
    ({ token, group, holder, receiver, resource, result }));
}
