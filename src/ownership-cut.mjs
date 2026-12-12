import { searchReversePaths } from './reverse-paths.mjs';

const compact = e => [e.source.id, e.type, e.nameOrIndex, e.target.id];
const annotated = e => e.type === 'internal' && typeof e.nameOrIndex === 'string' &&
  e.nameOrIndex.includes('pair in WeakMap');
const pair = e => {
  if (!annotated(e) || e.nameOrIndex.length > 512) return null;
  const m = /^\d+ \/ part of key \(.* @(\d+)\) -> value \(.* @(\d+)\) pair in WeakMap \(table @(\d+)\)$/.exec(e.nameOrIndex);
  if (!m) return null;
  const [key, value, table] = m.slice(1).map(Number);
  return [key, value, table].every(Number.isSafeInteger) && new Set([key, value, table]).size === 3 &&
    e.target.id === value ? { key, value, table } : null;
};

// Cross-check the backing storage and BOTH label halves. A matching string
// alone cannot justify changing an internal edge's interpretation.
function corroborate(index, edge) {
  const p = pair(edge);
  if (!p || p.table !== edge.source.id || edge.source.type !== 'array') return null;
  const { key, value, table } = p;
  try {
    if ([key, value, table].some(id => index.incomingCount(id) > 1024)) return null;
    const incoming = id => [...index.incomingEdges(id)];
    const tableOwners = incoming(table).filter(e => e.type === 'internal' && e.nameOrIndex === 'table');
    if (tableOwners.length !== 1 || tableOwners[0].source.name !== 'WeakMap') return null;
    const weak = e => e.source.id === table && e.type === 'weak';
    const values = incoming(value);
    if (!incoming(key).some(weak) || !values.some(weak)) return null;
    const halves = values.filter(e => {
      const q = pair(e);
      return q?.table === table && q.key === key && q.value === value;
    });
    if (halves.length !== 2 || !halves.some(e => e.source.id === key)) return null;
    return p;
  } catch (e) {
    if (e.code !== 'target-not-found') throw e;
    return null;
  }
}

// Refine only disputed paths. Allow key -> value without requiring the table
// to be live, an overapproximation of (table AND key) -> value. Exhaustion
// therefore suffices for disconnection under that conditional interpretation.
function conditionalBound(index, receiverId, options, skip, target, before, after) {
  let current = after, remaining = 200000;
  const ignored = new Set([skip]), pairs = [], counts = new Map([[target, 1]]);
  const filtered = {
    describeNode: index.describeNode,
    incomingCount(id) { return index.incomingCount(id) - (counts.get(id) ?? 0); },
    *incomingEdges(id) {
      for (const e of index.incomingEdges(id)) if (!ignored.has(e.edgeIndex)) yield e;
    }
  };
  const done = result => ({ result, pairs, examined: 200000 - remaining,
    alternate: result === 'alternate-without-pairs' && current !== after ? current.path.edges.map(compact) : undefined });
  if (!before.path || before.path.edges.some(annotated)) return done('unknown');
  while (current.path) {
    if (!current.path.edges.some(annotated)) return done('alternate-without-pairs');
    if (!remaining || pairs.length === 32) return done('unknown');
    const edge = current.path.edges.find(e => pair(e)?.table === e.source.id);
    const checked = edge && corroborate(index, edge);
    if (!checked) return done('unknown');
    ignored.add(edge.edgeIndex);
    counts.set(checked.value, (counts.get(checked.value) ?? 0) + 1);
    pairs.push(checked);
    current = searchReversePaths(filtered, receiverId, {
      ...options, maxEdges: Math.min(remaining, options.maxEdges ?? 200000)
    });
    remaining -= current.stats.examinedEdges;
  }
  return done(current.outcome === 'no-path-under-policy' ? 'disconnected' : 'unknown');
}

// Ask whether one literal edge suffices in a specific graph. Never delete the
// callback node or all edges to it. Another owner can hold the very same fn.
export function querySingleEdge(index, rootIds, receiverId, edge, limits = {}) {
  const [source, type, name, target] = edge;
  const matches = [];
  for (const e of index.incomingEdges(target)) {
    if (e.source.id === source && e.type === type && e.nameOrIndex === name) matches.push(e.edgeIndex);
  }
  if (type === 'weak' || matches.length !== 1)
    return { receiverId, edge, result: 'unknown', reason: 'missing-or-ambiguous-edge' };
  const [skip] = matches;
  const reduced = {
    describeNode: index.describeNode,
    incomingCount(id) { return index.incomingCount(id) - Number(id === target); },
    *incomingEdges(id) {
      for (const e of index.incomingEdges(id)) if (e.edgeIndex !== skip) yield e;
    }
  };
  const options = { ...limits, rootIds, edgePolicy: 'exclude-weak' };
  const before = searchReversePaths(index, receiverId, options);
  const after = searchReversePaths(reduced, receiverId, options);
  const result = before.outcome !== 'path-found' ? 'unknown'
    : after.outcome === 'no-path-under-policy' ? 'disconnected'
    : after.outcome === 'path-found' ? 'alternate-path' : 'unknown';
  return { receiverId, edge, result, before: before.outcome, after: after.outcome,
    examined: [before.stats.examinedEdges, after.stats.examinedEdges],
    conditional: conditionalBound(index, receiverId, options, skip, target, before, after),
    alternate: after.path?.edges.map(compact) };
}

export function inspectFindings(index, rootIds, findings) {
  return findings.flatMap(finding => {
    if (finding.followup) {
      const { holder, key, node } = finding.followup;
      return [querySingleEdge(index, rootIds, node, [holder, 'property', key, node])];
    }
    return finding.rows.map(({ followup }) => {
      const { edges, callbackId, nodeId } = followup;
      const entry = edges.filter(([_, type, , target]) => type === 'internal' && target === callbackId);
      if (entry.length !== 1) return { receiverId: nodeId, result: 'unknown', reason: 'ambiguous-callback' };
      return querySingleEdge(index, rootIds, nodeId, entry[0]);
    });
  });
}
