import { jquery371 } from './jquery-dispatch.mjs';
import { checkListenerInventory, observeListenerReceivers } from './listener-witness.mjs';
import { realpath } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export async function missingRetentionEvidence(series, seriesPath) {
  const identity = series.identity;
  if (identity?.kind !== 'same-isolate' || identity.asserted !== true || typeof identity.statement !== 'string' || !identity.statement.trim()) return 'same-isolate-not-established';
  const points = series.points;
  if (!Array.isArray(points) || !points.some(p => p?.phase === 'baseline') || points.filter(p => p?.phase === 'back').length < 3) return 'insufficient-close-checkpoints';
  if (!Array.isArray(series.rootIds) || !series.rootIds.length) return 'no-declared-root';
  const epoch = identity.epochId ?? points[0]?.epochId;
  if (typeof epoch !== 'string' || !epoch.trim()) return 'capture-epoch-not-established';
  if (points.some(p => p.epochId !== undefined) && points.some(p => p.epochId !== epoch)) return 'inconsistent-capture-epoch';
  if (points.length <= 12 && points.every(p => typeof p.path === 'string' && p.path)) {
    const paths = await Promise.all(points.map(p => realpath(resolve(dirname(seriesPath), p.path))));
    if (new Set(paths).size !== paths.length) return 'reused-checkpoint';
  }
  return null;
}

const dataSlot = (type, name) => type === 'element' || (type === 'property' && name !== '__proto__');
const supportedPath = path => path?.edges.length > 0 && path.edges.every(edge =>
  edge.source.type === 'object' && edge.target.type === 'object' && dataSlot(edge.type, edge.nameOrIndex));

function rankingContext(selection, inspectedInstanceCount) {
  return {
    purpose: 'exploratory-persistent-retention-ranking',
    anomalyAssessment: { status: 'unknown', reason: 'no-independent-lifetime-evidence',
      scope: 'All rows. This analysis measures heap observations only. A capacity, release obligation or intervention must be assessed independently.' },
    leakVerdict: 'not-determined',
    identityAuthority: 'caller-declared same isolate and capture epoch',
    scope: {
      population: 'Sampled baseline-absent final-back instances in screened candidate families.',
      selectedGroupCount: selection?.groups.length ?? null,
      inspectedInstanceCount,
      omittedGroupCount: selection?.omittedGroupCount ?? null,
      omittedInstanceCountInSelectedGroups: selection?.omittedInstanceCount ?? null,
      instancesInOmittedGroups: 'not-enumerated',
      limitations: 'Baseline-existing objects, objects outside screened families and budget omissions are outside the ranking. Only supported paths from declared roots can qualify.',
    },
  };
}

export function unknownRetentionRanking(reason, { inspectedInstanceCount = null } = {}) {
  return { ...rankingContext(undefined, inspectedInstanceCount), status: 'unknown', reason, checkpoints: [], pathCheckpoint: null, ranked: [], unranked: [] };
}

// The census already validated each immutable heap. Read only the outgoing slots
// of objects on the selected paths. Keep no whole graph across checkpoints.
function observeHolders(heap, watched) {
  const meta = heap.snapshot.meta;
  const nf = Object.fromEntries(meta.node_fields.map((field, i) => [field, i]));
  const ef = Object.fromEntries(meta.edge_fields.map((field, i) => [field, i]));
  const nt = meta.node_types[nf.type], et = meta.edge_types[ef.type];
  const nw = meta.node_fields.length, ew = meta.edge_fields.length;
  const seen = new Map();
  let edgeStart = 0;
  for (let n = 0; n < heap.nodes.length; n += nw) {
    const end = edgeStart + heap.nodes[n + nf.edge_count] * ew;
    const id = heap.nodes[n + nf.id], tracked = watched.get(id);
    if (tracked && nt[heap.nodes[n + nf.type]] === 'object') {
      const children = new Set(), matches = new Set();
      for (let e = edgeStart; e < end; e += ew) {
        const type = et[heap.edges[e + ef.type]], to = heap.edges[e + ef.to_node];
        const name = type === 'property' ? heap.strings[heap.edges[e + ef.name_or_index]] : null;
        if (!dataSlot(type, name) || nt[heap.nodes[to + nf.type]] !== 'object') continue;
        const child = heap.nodes[to + nf.id];
        if (tracked.countChildren) children.add(child);
        for (const edge of tracked.byTarget.get(child) ?? []) {
          if (edge.type === type && (type === 'element' || edge.nameOrIndex === name)) matches.add(edge);
        }
      }
      seen.set(id, { count: children.size, matches });
    }
    edgeStart = end;
  }
  return seen;
}

function recentGrowth(counts, last) {
  const [a, b, c] = counts.slice(last - 2, last + 1);
  if (a === null || b === null || c === null || !(a < b && b < c)) return null;
  if (counts.slice(0, last).some(count => count !== null && count >= c)) return null;
  return c - a;
}

function compareLeads(a, b) {
  return b.consecutiveCloses - a.consecutiveCloses || b.recentGrowth - a.recentGrowth ||
    Number(a.growthBasis !== 'direct-holder') - Number(b.growthBasis !== 'direct-holder') || a.nodeId - b.nodeId;
}

async function rankRegisteredReceivers(points, unranked, last, series, readBoundHeap, dispatchTargets) {
  const inventory = series.listenerInventory;
  const authority = 'Caller-collected CDP records bracket each hashed checkpoint. Collection and isolate identity are unauthenticated.';
  const unknown = reason => ({ summary: { status: 'unknown', authority, reason }, replacements: new Map() });
  const problem = checkListenerInventory(inventory, series.identity, series.rootIds, points);
  if (problem) return unknown(problem);
  if (points.at(-1).phase !== 'followup') return unknown('listener-followup-required');
  const eligible = new Set(unranked.filter(row => row.reason === 'no-supported-strong-path').map(row => row.nodeId));
  const seen = [];
  for (const [i, point] of points.entries()) {
    const evidence = inventory.checkpoints[i];
    const heap = await readBoundHeap(point, evidence.snapshotSha256);
    if (!heap) return unknown('listener-snapshot-digest-mismatch');
    const observation = observeListenerReceivers(heap, evidence.before, eligible, dispatchTargets ? {adapters:[jquery371],dispatchTargets} : {});
    if (observation.reason) return unknown(observation.reason);
    seen.push(observation);
    await new Promise(done => setImmediate(done));
    global.gc?.();
  }
  const replacements = new Map(), applications = new Map();
  let dispatchCoverage;
  if (dispatchTargets) {
    const rows = new Map();
    for (const [i,stage] of seen.entries()) for (const witness of stage.witnesses.values()) {
      if (!witness.dispatch) continue;
      if (!rows.has(witness.targetId)) rows.set(witness.targetId,{nodeId:witness.targetId,observations:points.map(()=>false)});
      rows.get(witness.targetId).observations[i]=true;
    }
    dispatchCoverage = {unit:'selected object with at least one verified application receiver path at the indicated checkpoint',
      profile:'jquery-3.7.1-direct-events', inspected:dispatchTargets.size, rows:[...rows.values()],
      truncatedCheckpoints:seen.flatMap((s,i)=>s.dispatchTruncated?[i]:[]),
      limitation:'Only direct ordinary application handlers of the pinned dispatcher and supported receiver slots are eligible. Observations describe sampled relationships. Ranking and lifetime assessment are separate.'};
  }
  for (const [token, witness] of seen[last].witnesses) {
    const { targetId, registration, suffix, cohort, dispatch } = witness;
    if (dispatch && !eligible.has(targetId)) continue;
    const observations = seen.map(point => point.witnesses.has(token));
    const growthOccupancy = seen.map(point => point.cohorts.get(cohort) ?? (dispatch && point.registered.has(witness.nativeKey) ? null : 0));
    let consecutiveCloses = 0;
    for (let i = last; i >= 1 && points[i].phase === 'back' && observations[i]; i--) consecutiveCloses++;
    const growth = recentGrowth(growthOccupancy, last);
    const reason = dispatch && growthOccupancy.includes(null) ? 'dispatch-stage-unverified' : consecutiveCloses < 2 ? 'strong-path-not-repeated' : !observations.at(-1) ? 'followup-path-not-observed'
      : growth === null ? 'holder-growth-not-sustained' : null;
    const { phase, cycle } = points[last];
    const candidate = { rootId: registration.rootId, holderId: suffix.at(-1).sourceId, consecutiveCloses, observations,
      growthBasis: dispatch ? 'verified-dispatch-cohort' : 'registered-listener-cohort', growthHolderId: dispatch?.arrayId ?? registration.rootId, growthOccupancy,
      observedPath: { checkpoint: { phase, cycle }, registration, ...(dispatch ? {dispatch} : {}), edges: suffix },
      ...(reason ? { status: 'unknown', reason } : { status: 'persistent-retention-lead', recentGrowth: growth }) };
    const pool = dispatch ? applications : replacements;
    const existing = pool.get(targetId);
    // Keep the strongest repeated valid witness, never count multiple event types as multiple hits.
    if (!existing || Number(!reason) > Number(!existing.reason) || Boolean(reason) === Boolean(existing.reason) &&
        (consecutiveCloses > existing.consecutiveCloses || consecutiveCloses === existing.consecutiveCloses &&
         (growth ?? 0) > (existing.recentGrowth ?? 0))) pool.set(targetId, candidate);
  }
  for (const [id,row] of applications) {
    const current = replacements.get(id);
    if (!current || (current.reason && !row.reason)) replacements.set(id,row);
  }
  return { summary: { status: 'observed', authority, profile: inventory.profile, ...(dispatchCoverage ? {dispatchCoverage} : {}),
    interpretation: dispatchCoverage ? 'Each sampled checkpoint combines a bracketed native registration and its exact heap bytes. A dispatch witness additionally requires the pinned library code and method positions, the owner’s private cache linked to this native function, a current handler record, and the application receiver slots. Application counts are distinct closures in the verified event array. Counts for an active but unverified dispatcher are unknown. These facts establish one observed relationship only.' : 'One exact DOM owner, event type, capture flag and original callback were inventoried before and after each checkpoint. Only the reported receiver suffix is read from the heap. Native backing edges remain traversal hints. growthOccupancy counts distinct registered closures for this owner, event type and capture flag. Observations recheck the same registration and receiver suffix at each stage.' }, replacements };
}

export async function rankRetentionLeads(points, selection, readHeap, series, readBoundHeap, {dispatchWitness = false, offline = null} = {}) {
  const ranked = [], unranked = [], nested = [], pending = [], watched = new Map();
  const last = points.findLastIndex(point => point.phase === 'back');
  const checkpoints = points.map(({ phase, cycle }) => ({ phase, cycle }));
  const pathCheckpoint = checkpoints[last];
  for (const group of selection.groups) for (const instance of group.instances) {
    const row = { nodeId: instance.nodeId, name: group.name, familyKey: group.familyKey };
    const path = instance.path?.path ?? instance.path?.witnessPath;
    if (instance.followup === 'absent') {
      unranked.push({ ...row, status: 'absent-at-followup' });
    } else if (instance.observedBackCount < 2 || instance.followup === 'identity-shape-changed' || !supportedPath(path)) {
      const reason = instance.observedBackCount < 2 ? 'only-one-close' : instance.followup === 'identity-shape-changed' ? 'identity-shape-changed' : 'no-supported-strong-path';
      unranked.push({ ...row, status: 'unknown', reason });
    } else {
      const holderId = path.edges.at(-1).source.id;
      for (const edge of path.edges) {
        if (!watched.has(edge.source.id)) watched.set(edge.source.id, { byTarget: new Map(), countChildren: false });
        const { byTarget } = watched.get(edge.source.id);
        if (!byTarget.has(edge.target.id)) byTarget.set(edge.target.id, []);
        byTarget.get(edge.target.id).push(edge);
      }
      watched.get(holderId).countChildren = true;
      const parentId = path.edges.at(-2)?.source.id;
      if (parentId !== undefined) watched.get(parentId).countChildren = true;
      pending.push({ row, path, holderId, parentId, observations: [], occupancy: [], parentCounts: [] });
    }
  }
  if (pending.length || offline?.needsStages) for (const [phaseIndex,point] of points.entries()) {
    let heap = await readHeap(point);
    const seen = pending.length ? observeHolders(heap, watched) : new Map();
    if (offline?.needsStages) offline.inspect(heap, phaseIndex, pending.length > 0);
    heap = null;
    for (const entry of pending) {
      entry.occupancy.push(seen.get(entry.holderId)?.count ?? null);
      if (entry.parentId !== undefined) entry.parentCounts.push(seen.get(entry.parentId)?.count ?? null);
      entry.observations.push(entry.path.edges.every(edge => seen.get(edge.source.id)?.matches.has(edge)));
    }
    await new Promise(done => setImmediate(done));
    global.gc?.();
  }
  for (const { row, path, holderId, parentId, observations, occupancy, parentCounts } of pending) {
    let consecutiveCloses = 0;
    for (let i = last; i >= 1 && observations[i]; i--) consecutiveCloses++;
    const observedPath = { checkpoint: pathCheckpoint, edges: path.edges.map(edge => ({
      sourceId: edge.source.id, targetId: edge.target.id, type: edge.type, nameOrIndex: edge.nameOrIndex,
    })) };
    const evidence = { holderId, rootId: path.declaredRootId, observedPath, occupancy, observations, consecutiveCloses };
    if (consecutiveCloses < 2 || (points.length > last + 1 && !observations.at(-1))) {
      const reason = consecutiveCloses < 2 ? 'strong-path-not-repeated' : 'followup-path-not-observed';
      unranked.push({ ...row, ...evidence, status: 'unknown', reason });
      continue;
    }
    const direct = recentGrowth(occupancy, last);
    if (direct !== null) {
      ranked.push({ ...row, ...evidence, recentGrowth: direct, growthBasis: 'direct-holder', status: 'persistent-retention-lead' });
      continue;
    }
    // A new wrapper can own a single persistent child while its parent accumulates wrappers.
    // Measure exactly one additional hop on the same repeatedly observed chain.
    const soleChild = occupancy[0] === null && occupancy.every((count, i) => !observations[i] || count === 1);
    const indirect = parentId !== undefined && soleChild ? recentGrowth(parentCounts, last) : null;
    if (indirect !== null) nested.push({ ...row, ...evidence, recentGrowth: indirect, growthBasis: 'parent-of-single-child-holder',
      growthHolderId: parentId, growthOccupancy: parentCounts, status: 'persistent-retention-lead' });
    else unranked.push({ ...row, ...evidence, status: 'unknown', reason: 'holder-growth-not-sustained' });
  }
  // Keep one indirect representative per growing parent, limiting expansion of normal filling caches.
  const represented = new Set();
  for (const row of nested.sort(compareLeads)) {
    if (represented.has(row.growthHolderId)) unranked.push({ ...row, status: 'unknown', reason: 'nested-representative-limit' });
    else { represented.add(row.growthHolderId); ranked.push(row); }
  }
  ranked.sort(compareLeads);
  let listenerWitness;
  if (series?.listenerInventory !== undefined) {
    const dispatchTargets = dispatchWitness ? new Set(selection.groups.flatMap(g=>g.instances.map(i=>i.nodeId))) : null;
    const { summary, replacements } = await rankRegisteredReceivers(points, unranked, last, series, readBoundHeap, dispatchTargets);
    listenerWitness = summary;
    const added = [];
    for (let i = unranked.length - 1; i >= 0; i--) {
      const previous = unranked[i], evidence = replacements.get(previous.nodeId);
      if (!evidence) continue;
      const { reason, ...base } = previous;
      const row = { ...base, ...evidence };
      if (evidence.reason) unranked[i] = row;
      else { unranked.splice(i, 1); added.push(row); }
    }
    // Keep the original data-slot ranking intact. Registration cohorts form a
    // separate evidence class after it, with the same repetition/growth ordering.
    ranked.push(...added.sort((a,b) => Number(a.growthBasis==='verified-dispatch-cohort') - Number(b.growthBasis==='verified-dispatch-cohort') || compareLeads(a,b)));
  }
  const offlinePaths = offline?.finish(ranked, unranked, recentGrowth);
  ranked.forEach((entry, i) => { entry.rank = i + 1; });
  const partial = selection.omittedGroupCount > 0 || selection.omittedInstanceCount > 0;
  const status = ranked.length ? 'leads-found' : partial || unranked.some(row => row.status === 'unknown') ? 'unknown' : 'no-ranked-leads';
  const context = rankingContext(selection, ranked.length + unranked.length);
  if (listenerWitness) context.anomalyAssessment.scope = 'All rows. Heap objects, receiver slots and any corroborated registrations describe retention at sampled checkpoints. A capacity, release obligation or intervention must be assessed independently.';
  return { ...context, status, checkpoints, pathCheckpoint,
    pathInterpretation: listenerWitness ? 'Each observedPath identifies one witness at the stated checkpoint. Data-slot witnesses recheck named properties and element membership. Registration witnesses recheck the DOM owner, original callback and exact receiver slots. The generic candidate graph may show another literal path. A false observation leaves that holder unresolved at that stage. Data-slot occupancy counts direct children; registered cohort counts are reported separately.' : 'Candidate paths, holder IDs and slot labels refer to one witnessed chain at the final back. Other holders and causes are unresolved. Observations follow checkpoint order and recheck the same object IDs, named properties and element membership; element indices may move. A false observation leaves the holder at that checkpoint unknown. Occupancy counts distinct direct object children of the final-back holder. For a nested representative, growthOccupancy measures its parent independently.',
    ...(offlinePaths ? {offlinePaths} : {}), ...(listenerWitness ? { listenerWitness } : {}), ranked, unranked };
}
