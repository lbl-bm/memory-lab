import { isDeepStrictEqual } from 'node:util';
import { readBoundJson } from './heap-identity.mjs';
import { buildIncomingIndex } from './incoming-index.mjs';
import { searchReversePaths } from './reverse-paths.mjs';

const positive = n => Number.isSafeInteger(n) && n > 0;
const framesOk = frames => frames === undefined || (Array.isArray(frames) && frames.length <= 16 &&
  frames.every(s => typeof s === 'string' && s.length <= 4096));
const compact = e => [e.source.id, e.type, e.nameOrIndex, e.target.id];

// Verify a concrete V8 route, not arbitrary reachability from a long-lived doc.
// This deliberately narrow adapter accepts lib0's Map -> Set of callbacks and
// direct lexical receiver captures. Other emitters and closure shapes abstain.
function project(heap, observation) {
  const index = buildIncomingIndex(heap);
  const { node_fields: nf, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
  const nw = nf.length, ew = ef.length, types = et[ef.indexOf('type')];
  const starts = new Uint32Array(index.stats.nodeCount + 1);
  for (let i = 0; i < index.stats.nodeCount; i++) starts[i + 1] = starts[i] + heap.nodes[i * nw + nf.indexOf('edge_count')];
  function unique(node, type, name) {
    let match;
    if (!node || starts[node.nodeIndex + 1] - starts[node.nodeIndex] > 1024) return null;
    for (let i = starts[node.nodeIndex]; i < starts[node.nodeIndex + 1]; i++) {
      if (types[heap.edges[i * ew + ef.indexOf('type')]] !== type ||
          heap.strings[heap.edges[i * ew + ef.indexOf('name_or_index')]] !== name) continue;
      if (match) return null;
      match = index.describeNode(heap.nodes[heap.edges[i * ew + ef.indexOf('to_node')] + nf.indexOf('id')]);
    }
    return match;
  }
  const facts = new Map();
  let remaining = 100000;
  for (const row of observation.registrations) {
    if (!row.active || !positive(row.callback) || !positive(row.set) || !remaining) continue;
    try {
      const search = searchReversePaths(index, row.callback, { rootIds: [observation.holder],
        edgePolicy: 'exclude-weak', maxDepth: 5, maxNodes: 1500, maxEdges: Math.min(10000, remaining) });
      remaining -= search.stats.examinedEdges;
      const path = search.path;
      if (!path || path.edges.length !== 5 || path.nodes[1].name !== 'Map' || path.nodes[3].name !== 'Set' ||
          path.nodes[3].id !== row.set || path.nodes[5].type !== 'closure' ||
          path.edges[0].type !== 'property' || path.edges[0].nameOrIndex !== '_observers' ||
          path.edges.slice(1).some((edge, i) => edge.type !== 'internal' ||
            (i % 2 ? !/^\d+$/.test(edge.nameOrIndex) : edge.nameOrIndex !== 'table'))) continue;
      const context = unique(path.nodes[5], 'internal', 'context');
      const receiver = unique(context, 'context', 'this');
      if (receiver?.type !== 'object') continue;
      facts.set(row.id, { nodeId: receiver.id, name: receiver.name, holderId: observation.holder,
        callbackId: row.callback, edges: [...path.edges.map(compact),
          [row.callback, 'internal', 'context', context.id], [context.id, 'context', 'this', receiver.id]] });
    } catch (error) {
      if (!['target-not-found', 'root-not-found'].includes(error.code)) throw error;
    }
  }
  return facts;
}

function validObservation(o) {
  if (!positive(o?.holder) || !positive(o.sequence) || !Array.isArray(o.scopes) || o.scopes.length > 128 ||
      !Array.isArray(o.registrations) || o.registrations.length > 256) return false;
  return o.scopes.every(s => typeof s?.id === 'string' && s.id && positive(s.start) && s.start <= o.sequence) &&
    new Set(o.scopes.map(s => s.id)).size === o.scopes.length &&
    o.registrations.every(r => positive(r?.id) && positive(r.added) && r.added <= o.sequence &&
      typeof r.event === 'string' && typeof r.active === 'boolean' && framesOk(r.frames) && framesOk(r.releaseFrames)) &&
    new Set(o.registrations.map(r => r.id)).size === o.registrations.length;
}

export async function openOwnership(path, epochId, points) {
  const { value, sha256 } = await readBoundJson(path, 2 * 1024 ** 2);
  if (value?.adapter === 'persistent-properties') {
    const { openProperties } = await import('./ownership-properties.mjs');
    return openProperties({ value, sha256 }, epochId, points);
  }
  const checkpoints = value?.checkpoints;
  let reason = null;
  if (value?.schemaVersion !== '0.1.0' || value.adapter !== 'lib0-subscriptions' || typeof epochId !== 'string' || !epochId || value.epochId !== epochId ||
      !Array.isArray(checkpoints) || checkpoints.length !== points.length || points.at(-1).phase !== 'followup' ||
      !checkpoints.slice(-2).every(p => validObservation(p?.observation))) reason = 'unbound-capture';
  else if (value.authority !== 'asserted' || typeof value.statement !== 'string' || !value.statement.trim()) reason = 'missing-contract';
  const projections = [];
  return {
    observe(point, heap) {
      if (reason) return;
      const i = points.indexOf(point), source = checkpoints[i];
      if (point.phase !== source?.phase || point.cycle !== source.cycle || point.sha256 !== source.sha256) {
        reason = 'snapshot-mismatch';
        return;
      }
      if (i >= points.length - 2) projections.push({ observation: source.observation, facts: project(heap, source.observation) });
    },
    finish(comparison, indexes) {
      const result = reason ? { status: 'unknown', reason, findings: [], decisions: [] } :
        assessOwnership(projections, comparison.candidates, indexes);
      return { evidenceSha256: sha256, ...result };
    }
  };
}

// Pure join over scopes, independently projected witnesses and the COMPLETE
// original family order (before the generic display/sample cap). No source
// coordinates, symbol names, event types or evaluator labels select the family.
export function assessOwnership([back, follow], candidates, indexes) {
  const a = back.observation, b = follow.observation;
  const decisions = [], groups = new Map();
  if (!a.registrations.length) return { status: 'unknown', reason: 'no-registrations', findings: [], decisions };
  if (a.holder !== b.holder || b.sequence < a.sequence) return { status: 'unknown', reason: 'holder-changed', findings: [], decisions };
  for (const row of a.registrations) {
    const verdict = (status, reason) => decisions.push({ registration: row.id, scope: row.scope, status, reason });
    const owner = a.scopes.find(s => s.id === row.scope), end = owner?.end;
    const later = b.registrations.find(r => r.id === row.id);
    if (!owner || !isDeepStrictEqual(owner, b.scopes.find(s => s.id === row.scope)) ||
        (row.active && a.registrations.some(other => other !== row && other.active && other.callback === row.callback && other.scope !== row.scope)) ||
        row.ambiguous !== false || !isDeepStrictEqual(row, later) || row.added <= owner.start) {
      verdict('unknown', 'ambiguous-registration'); continue;
    }
    if (owner.release === 'shared' && end === null) { verdict('shared', 'scope-open'); continue; }
    if (owner.release !== 'at-end' || !positive(end) || end <= row.added || end > a.sequence) {
      verdict('unknown', 'deadline-not-observed'); continue;
    }
    if (!row.active && positive(row.removed) && row.removed > row.added && row.removed <= end) {
      verdict('released', 'matched-off'); continue;
    }
    const first = back.facts.get(row.id), last = follow.facts.get(row.id);
    if (!row.active || row.removed !== null || !first || !last || last.nodeId !== first.nodeId ||
        last.callbackId !== first.callbackId || indexes[0].allIds.has(first.nodeId)) {
      verdict('unknown', 'insufficient-retention-evidence'); continue;
    }
    const alias = [...follow.facts].some(([id, fact]) => id !== row.id && fact.nodeId === last.nodeId &&
      b.registrations.find(r => r.id === id)?.scope !== row.scope);
    if (alias) { verdict('unknown', 'shared-receiver'); continue; }
    const rank = candidates.findIndex(g => indexes.at(-2).byGroup.get(g.familyKey)?.has(first.nodeId) &&
      indexes.at(-1).byGroup.get(g.familyKey)?.has(first.nodeId)) + 1;
    if (!rank) { verdict('unknown', 'outside-candidate-families'); continue; }
    // Enrich AFTER selection with an observed sibling unsubscribe in the
    // same mounting call. This identifies a teardown to review, not a fix.
    const sibling = a.registrations.find(r => r.scope === row.scope && r.removed && r.removed <= end &&
      r.frames?.[1] && r.frames[1] === row.frames?.[1] && r.releaseFrames?.length);
    if (!groups.has(rank)) groups.set(rank, []);
    groups.get(rank).push({ registration: row.id, scope: row.scope, ownerKind: owner.kind, event: row.event, added: row.added, end,
      back: first, followup: last, registeredAt: row.frames, siblingRelease: sibling?.releaseFrames ?? null });
  }
  const findings = [];
  for (const [baselineRank, rows] of groups) {
    const repeat = new Set(rows.map(r => r.scope)).size >= 2 && new Set(rows.map(r => r.back.nodeId)).size >= 2;
    for (const r of rows) decisions.push({ registration: r.registration, scope: r.scope,
      status: repeat ? 'retained-after-end' : 'unknown', reason: repeat ? 'repeated-closed-scopes' : 'single-scope' });
    if (repeat) findings.push({ baselineRank, familyKey: candidates[baselineRank - 1].familyKey, name: rows[0].back.name, rows });
  }
  findings.sort((a, b) => a.baselineRank - b.baselineRank);
  const top = findings[0], witness = top?.rows[0];
  const counts = {};
  for (const { status } of decisions) counts[status] = (counts[status] ?? 0) + 1;
  const firstEvidence = witness ? { priority: 1, baselineRank: top.baselineRank, receiver: top.name,
    ownerKind: witness.ownerKind, basis: 'Active after declared end at both back and followup. Map → Set → callback → captured receiver. Sibling teardown is a review hint.',
    closedScopes: new Set(top.rows.map(r => r.scope)).size, sampleScope: witness.scope, endedAt: witness.end,
    event: witness.event, holderId: witness.followup.holderId, callbackId: witness.followup.callbackId,
    receiverId: witness.followup.nodeId, registration: witness.registeredAt?.slice(0, 2),
    reviewTeardown: witness.siblingRelease?.slice(0, 2) ?? null, detail: 'ownership.findings[0]' } : null;
  return { status: counts.unknown ? 'partial' : 'evaluated', counts, firstEvidence, findings, decisions,
    interpretation: 'Only the listed registrations have evidence. The rest of the family may be shared. Teardown is a sibling stack hint. Requires asserted boundaries, complete observer coverage and V8 Map/Set layout. No automatic repair or universal leak verdict.' };
}
