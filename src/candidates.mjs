import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { censusObjects, compareCensuses, validatePoints } from './snapshot-growth.mjs';
import { censusCandidateFamilies } from './candidate-families.mjs';
import { buildIncomingIndex } from './incoming-index.mjs';
import {batchEvidence} from './batch-retention.mjs';
import {prepareTerminal} from './terminal-receipts.mjs';
import {ownershipRun,finishOwnership} from './aba-ownership.mjs';
import { searchCandidatePathsWithFallback } from './candidate-paths.mjs';
import { buildDominatorTree, dominatorLimits } from './dominator.mjs';
import { loadProbeAccounting, subtractProbeOwned } from './candidate-accounting.mjs';
import { compareSurvivorFamilies } from './survivor-candidates.mjs';
import { comparePair, prioritizePair } from './paired-workflow.mjs';
import {exchangeFour} from './four-seat-exchange.mjs';
import {activeDelivery,deliveryEvidence} from './active-release.mjs';
import { localMeter, prepareLocal, observeOrdinary, decideLocal } from './local-release.mjs';
import { bindMembership, entryLedger, entryLimits, proposeEntry } from './paired-entry.mjs';
import { SortedSnapshotIds } from './snapshot-id-set.mjs';
import { collectCandidateSourceHints, candidateSourceLimits } from './candidate-source-hints.mjs';
import { missingRetentionEvidence, rankRetentionLeads, unknownRetentionRanking } from './retention-ranking.mjs';

export const candidateLimits = Object.freeze({ maxPoints: 12, maxInputBytes: 256 * 1024 ** 2, maxGroups: 16, maxInstancesPerGroup: 8, maxInstances: 64, maxTotalPathEdges: 200000, maxOldSpaceMiB: 512, timeoutMs: 60000 });
const keyOf = group => group.familyKey ?? JSON.stringify([group.type, group.name]);

// This runs in the bounded analysis worker. Keep the full input text out of the
// caller's async locals while JSON.parse allocates the graph.
function readCandidateText(path) {
  const text = readFileSync(path, 'utf8');
  if (Buffer.byteLength(text, 'utf8') > candidateLimits.maxInputBytes) throw Error('Candidate snapshot exceeds 256 MiB');
  global.gc?.();
  return text;
}

export function validateCandidateSeries(series) {
  if (series?.schemaVersion !== '0.1.0') throw Error('Expected candidate series schemaVersion 0.1.0');
  if (series.identity?.kind !== 'same-isolate' || series.identity?.asserted !== true || typeof series.identity.statement !== 'string' || !series.identity.statement.trim()) throw Error('Cross-snapshot IDs require an explicit same-isolate collection statement');
  validatePoints(series.points);
  if (series.points.length > candidateLimits.maxPoints || series.points.some(point => typeof point.path !== 'string' || !point.path)) throw Error('Expected at most 12 snapshot paths');
  if (series.points.some(point => point.probeAccountingPath !== undefined) && series.points.some(point => typeof point.probeAccountingPath !== 'string' || !point.probeAccountingPath)) throw Error('Probe accounting must cover every point or none');
  if (!Array.isArray(series.rootIds) || !series.rootIds.length || series.rootIds.length > 128 || series.rootIds.some(id => !Number.isSafeInteger(id) || id < 0) || new Set(series.rootIds).size !== series.rootIds.length) throw Error('Expected 1..128 unique declared root IDs');
  if (series.scripts !== undefined && (!Array.isArray(series.scripts) || series.scripts.length > candidateSourceLimits.maxScripts || series.scripts.some(script => !script || typeof script.scriptId !== 'string' || typeof script.url !== 'string') || new Set(series.scripts.map(script => script.scriptId)).size !== series.scripts.length)) throw Error('Expected unique collector scriptId/url labels');
  const options = { maxGroups: 16, maxInstancesPerGroup: 8, maxInstances: 64, ...(series.selection ?? {}) };
  for (const [name, value] of Object.entries(options)) if (!['maxGroups', 'maxInstancesPerGroup', 'maxInstances'].includes(name) || !Number.isSafeInteger(value) || value < 1 || value > candidateLimits[name]) throw Error('Invalid candidate selection limit: ' + name);
  return options;
}

function describeCandidate(id,key,points,indexes,last,followup=points.findIndex(p=>p.phase==='followup')) {
  const present = points.map((point, i) => indexes[i].byGroup.get(key)?.has(id) ?? false);
  const first = present.findIndex(Boolean);
  return { nodeId: id, firstObservedCycle: points[first].cycle, present, observedBackCount: present.slice(1, last + 1).filter(Boolean).length, survivesEveryBack: present.slice(1, last + 1).every(Boolean),
    followup: followup < 0 ? 'not-measured' : present[followup] ? 'present' : indexes[followup].allIds.has(id) ? 'identity-shape-changed' : 'absent',
    interpretation: 'Baseline-absent instance in the final-back family. Presence and first-observed cycle refer to membership of that family, not allocation time. Source, business lifetime and defect are not inferred.' };
}

// Consider late cohorts, not just exemplars surviving the first back.
// Identical names remain separate instances; the group itself is only a heuristic.
export function selectCandidateInstances(points, comparison, indexes, options, layout = null, catalog = null) {
  const last = points.findLastIndex(point => point.phase === 'back'), followup = points.findIndex(point => point.phase === 'followup');
  const selectedGroups = layout ? comparison.candidates.filter(group => layout.has(keyOf(group))) : comparison.candidates.slice(0, options.maxGroups), groups = [];
  const selections = selectedGroups.map(group => {
    const key = keyOf(group);
    if (catalog?.has(key)) return {...catalog.get(key),ids:[]};
    const qualified = group.classification && group.classification !== 'continuous-growth' ? new Set(group.survivingNewIds) : null;
    const eligible = [...(indexes[last].byGroup.get(key) ?? [])].filter(id => !indexes[0].allIds.has(id) && (!qualified || qualified.has(id))).sort((a, b) => a - b);
    const cohortMap = new Map();
    for (const id of eligible) {
      const first = indexes.findIndex((index, position) => position <= last && index.byGroup.get(key)?.has(id));
      if (!cohortMap.has(first)) cohortMap.set(first, []);
      cohortMap.get(first).push(id);
    }
    const cohorts = [...cohortMap].sort(([a], [b]) => a - b).map(([first, ids]) => ({ firstObservedCycle: points[first].cycle, ids }));
    const sampleOrder = [];
    // Heap IDs are identities, not reliable allocation timestamps. Share the small
    // per-group budget across observed back cohorts, including minified same-name objects.
    for (let round = 0; sampleOrder.length < Math.min(eligible.length, options.maxInstancesPerGroup); round++) {
      for (const cohort of cohorts) if (round < cohort.ids.length && sampleOrder.length < options.maxInstancesPerGroup) sampleOrder.push(cohort.ids[round]);
    }
    const row = { group, key, eligible, cohorts, sampleOrder, ids: [], excludedBaselineInstanceCount: [...(indexes[last].byGroup.get(key) ?? [])].filter(id => indexes[0].allIds.has(id)).length };
    return row;
  });
  if (catalog) for (const row of selections) catalog.set(row.key,row);
  let total = 0;
  // Distribute the global budget across groups before taking a second instance.
  if (layout) {
    for (const selection of selections) {
      selection.ids = [...layout.get(selection.key)];
      if (selection.ids.length > options.maxInstancesPerGroup || selection.ids.some(id => !selection.eligible.includes(id))) throw Error('Invalid admission layout');
      total += selection.ids.length;
    }
    if (total > options.maxInstances || selections.length > options.maxGroups) throw Error('Admission exceeds candidate budget');
  } else for (let round = 0; round < options.maxInstancesPerGroup && total < options.maxInstances; round++) {
    for (const selection of selections) if (round < selection.sampleOrder.length && total < options.maxInstances) { selection.ids.push(selection.sampleOrder[round]); total++; }
  }
  for (const { group, key, eligible, cohorts, ids, excludedBaselineInstanceCount } of selections) {
    const instances = ids.map(id=>describeCandidate(id,key,points,indexes,last,followup));
    const { survivingNewIds, survivingNewInstances, ...summary } = group;
    groups.push({ ...summary, eligibleInstanceCount: eligible.length, excludedBaselineInstanceCount, selectedInstanceCount: instances.length, omittedInstanceCount: eligible.length - instances.length,
      cohorts: cohorts.map(cohort => ({ firstObservedCycle: cohort.firstObservedCycle, eligibleInstanceCount: cohort.ids.length, selectedInstanceCount: instances.filter(instance => instance.firstObservedCycle === cohort.firstObservedCycle).length })), instances });
  }
  return { groups, selectedInstanceCount: total, omittedGroupCount: comparison.candidates.length - selectedGroups.length,
    omittedInstanceCount: groups.reduce((sum, group) => sum + group.omittedInstanceCount, 0), unselectedGroupInstanceCounts: 'not-enumerated' };
}

export async function analyzeCandidateSeries(seriesPath, options = {}) {
  return analyze(seriesPath, options.rankRetention === true, options.entryPair, null, options.localPair, options.aba, options.terminal, options.batch, options.active);
}

// No external receiver or proof files can enter the same-process ablation.
export async function analyzeEntryAblation(seriesPath, pairPath) {
  const reference = await analyze(seriesPath,true);
  const meter = entryLedger('shared-verifier');
  const seriesDigest = createHash('sha256').update(await readFile(seriesPath)).digest('hex');
  const pair = await comparePair(seriesPath,pairPath,{has:()=>true},meter);
  const ids = new Set(reference.groups?.flatMap(g=>g.instances.map(i=>i.nodeId))??[]);
  const before = bindMembership(pair,ids);
  reference.singleArmOrder = reference.retentionRanking.ranked.map(i=>i.nodeId);
  reference.retentionRanking = prioritizePair(reference.retentionRanking,before);
  reference.pairedWorkflow = before;
  reference.pairedResources = {elapsedMs:pair.work.ms,maxRssKiB:process.resourceUsage().maxRSS};
  const coupled = await analyze(seriesPath,true,pairPath,{pair,meter,seriesDigest});
  return {reference,coupled};
}

async function analyze(seriesPath, rankRetention, entryPair, shared = null, localPair = null, abaMode = false, terminalMode = false, batchMode = false, active = false) {
  const started = performance.now(), absolute = resolve(seriesPath);
  if ((await stat(absolute)).size > 1024 ** 2) throw Error('Candidate series exceeds 1 MiB');
  const seriesBytes = await readFile(absolute);
  if (shared && createHash('sha256').update(seriesBytes).digest('hex') !== shared.seriesDigest) throw Error('Paired usual manifest changed');
  const series = JSON.parse(seriesBytes.toString('utf8'));
  if (rankRetention && series?.schemaVersion === '0.1.0') {
    const reason = await missingRetentionEvidence(series, absolute);
    if (reason) return { schemaVersion: '0.1.0', capability: 'multiple-growth-candidates', status: 'incomplete',
      input: { seriesPath: absolute }, retentionRanking: unknownRetentionRanking(reason, { inspectedInstanceCount: 0 }),
      resources: { elapsedMs: performance.now() - started, maxRssKiB: process.resourceUsage().maxRSS } };
  }
  const options = validateCandidateSeries(series);
  if(abaMode&&(entryPair||localPair||!rankRetention||series.points.some(p=>p.probeAccountingPath)))throw Error('Ordinary ABA requires an uninstrumented series and independent mode');
  if(terminalMode&&(abaMode||entryPair||localPair||!rankRetention||series.points.some(p=>p.probeAccountingPath)))throw Error('Terminal receipts require an independent ordinary series');
  if(batchMode&&(terminalMode||abaMode||entryPair||localPair||!rankRetention||series.listenerInventory||series.points.some(p=>p.probeAccountingPath)))throw Error('Batch retention requires ordinary snapshots');
  const batch=batchMode?batchEvidence(series,batchMode==='diagnostic'):null;
  const terminal=terminalMode?await prepareTerminal(series,absolute,terminalMode==='diagnostic'):null;
  const aba=abaMode?ownershipRun(series,absolute,abaMode!=='traversal-diagnostic'):null;
  const localStart=performance.now(),localWork=localPair?localMeter():null;
  const localCtx=localPair?await prepareLocal(absolute,localPair,series,localWork):null;
  const conditionalInput=entryPair||localPair;
  const points = series.points.map(point => ({ phase: point.phase, cycle: point.cycle, path: resolve(dirname(absolute), point.path), ...(point.probeAccountingPath ? { probeAccountingPath: resolve(dirname(absolute), point.probeAccountingPath) } : {}) }));
  let finalBackEdges = 0;
  let changedBeforeAdmission=false, decisionTaken=false;
  const ordinaryWork={heapReads:0,heapBytes:0,censusNodes:0,censusEdges:0};
  const lastBackPoint = points.findLast(point => point.phase === 'back');
  const accounting = new Map(), accountingSummaries = [], rawCensuses = [], nameCensuses = [], familyMetadata = [];
  const readHeap = async (point, bindAccounting = false) => {
    const info = await stat(point.path);
    if (conditionalInput) { ordinaryWork.heapReads++; ordinaryWork.heapBytes+=info.size; }
    if (info.size > candidateLimits.maxInputBytes) throw Error('Candidate snapshot exceeds 256 MiB');
    if(terminal?.needsBinding()){const bytes=await readFile(point.path);if(bytes.length>candidateLimits.maxInputBytes)throw Error('Candidate snapshot exceeds 256 MiB');terminal.bind(bytes,points.indexOf(point));return JSON.parse(bytes.toString('utf8'));}
    if(aba&&series.abaActive&&bindAccounting){const bytes=await readFile(point.path);if(bytes.length>candidateLimits.maxInputBytes)throw Error('Candidate snapshot exceeds 256 MiB');aba.bind(bytes,points.indexOf(point));return JSON.parse(bytes.toString('utf8'));}
    if (conditionalInput && !point.probeAccountingPath) {
      const bytes=await readFile(point.path), expected=series.listenerInventory?.checkpoints?.[points.indexOf(point)]?.snapshotSha256;
      if (expected && createHash('sha256').update(bytes).digest('hex')!==expected) {
        if (decisionTaken) throw Error('Paired usual snapshot changed after candidate admission');
        changedBeforeAdmission=true;
      }
      return JSON.parse(bytes.toString('utf8'));
    }
    if (bindAccounting && point.probeAccountingPath) {
      const bytes = await readFile(point.path);
      if (bytes.length > candidateLimits.maxInputBytes) throw Error('Candidate snapshot exceeds 256 MiB');
      accounting.set(point, await loadProbeAccounting(point.probeAccountingPath, bytes));
      return JSON.parse(bytes.toString('utf8'));
    }
    if(batch?.active()){
      const bytes=readFileSync(point.path);
      if(bytes.length>candidateLimits.maxInputBytes)throw Error('Candidate snapshot exceeds 256 MiB');
      batch.bind(bytes,points.indexOf(point));
      return JSON.parse(bytes.toString('utf8'));
    }
    return JSON.parse(readCandidateText(point.path));
  };
  const censuses = [], indexes = [];
  for (const point of points) {
    let heap = await readHeap(point, true); global.gc?.(); // Release the input Buffer/JSON text before building graph indexes.
    if (conditionalInput) {ordinaryWork.censusNodes+=heap.snapshot.node_count;ordinaryWork.censusEdges+=heap.snapshot.edge_count;}
    if (conditionalInput && point === lastBackPoint) finalBackEdges = heap.snapshot.edge_count;
    const raw = censusObjects(heap), owned = accounting.get(point);
    if (owned) { const filtered = subtractProbeOwned(heap, raw, owned); nameCensuses.push(filtered.groups); accountingSummaries.push(filtered.summary); }
    else nameCensuses.push(raw);
    const onValidatedIndex=terminal?.needsBinding()?(index=>terminal.observe(heap,index,points.indexOf(point))):aba?(index=>aba.stage(heap,index)):localCtx&&!localCtx.failure&&!changedBeforeAdmission&&!owned?
      index=>observeOrdinary(localCtx,points.indexOf(point),heap,index,localWork):null;
    let families = censusCandidateFamilies(heap, { excludedIds: owned?.ids ?? new Set(), collectIds: true, onValidatedIndex });
    censuses.push(families.groups); rawCensuses.push(families.rawGroups); familyMetadata.push(families.metadata);
    indexes.push({ allIds: new SortedSnapshotIds(families.allIds), byGroup: new Map([...families.byGroup].map(([key, ids]) => [key, new SortedSnapshotIds(ids)])) });
    heap = null; families = null;
    // Finish the previous reader's promise turn before allocating the next graph.
    await new Promise(done => setImmediate(done));
    global.gc?.();
  }
  if (new Set(accountingSummaries.map(row => row.epochId)).size > 1) throw Error('probe-accounting-epoch-mismatch');
  if (accountingSummaries.length && series.identity.epochId !== undefined && accountingSummaries.some(row => row.epochId !== series.identity.epochId)) throw Error('probe-accounting-series-epoch-mismatch');
  const comparison = compareSurvivorFamilies(points, indexes, censuses);
  const rawComparison = compareCensuses(points, rawCensuses);
  const nameComparison = compareCensuses(points, nameCensuses);
  const catalog = conditionalInput ? new Map() : null;
  const select=(p,c,i,o,layout)=>selectCandidateInstances(p,c,i,o,layout,catalog);
  let selection = select(points,comparison,indexes,options);
  let pairedEntry, pairedWorkflow, activeRelease;
  if (conditionalInput) {
    // Leave enough for the exact original search even if a partially checked pair becomes invalid.
    // A BFS reads each edge at most once per search: one prefix and at most one reverse BFS per target.
    const literalReserve = Math.min(entryLimits.work, Math.min(50000,finalBackEdges)+selection.selectedInstanceCount*finalBackEdges);
    const meter = localWork ?? shared?.meter ?? entryLedger('cold',literalReserve);
    const unavailable={status:'unknown',reason:'ordinary-bytes-or-probe-accounting-unavailable',transitions:[],decisions:[],work:{heaps:0,bytes:0,ms:0}};
    const proof = changedBeforeAdmission || accountingSummaries.length ? unavailable :
      localCtx ? decideLocal(localCtx,localWork) : shared?.pair ?? await comparePair(absolute,entryPair,{has:()=>true},meter);
    if(localCtx)proof.work={heaps:0,bytes:meter.work.descriptorBytes,ms:Math.round(performance.now()-localStart),referenceHeaps:0};
    decisionTaken=proof.status==='compared';
    const originallySelected = selection.groups.flatMap(g=>g.instances.map(i=>i.nodeId));
    const standby=active==='exchange'?deliveryEvidence(localCtx,proof,meter):null;
    const proposed = standby ? exchangeFour({points,comparison,indexes,options,baseline:selection,evidence:standby,select,catalog,meter,describe:describeCandidate}) : active ? {selection,report:{status:'unchanged',reason:'fixed-ordinary-selection',newCount:originallySelected.length,oldCount:originallySelected.length,added:[],displaced:[]}} : proposeEntry(points,comparison,indexes,options,selection,proof,select,meter,catalog);
    selection = proposed.selection;
    const chosen = new Set(selection.groups.flatMap(g=>g.instances.map(i=>i.nodeId)));
    pairedWorkflow = bindMembership(proof,chosen);
    if(active)activeRelease=activeDelivery(localCtx,pairedWorkflow,meter,standby);
    const localScope=decisionTaken?
      'At certified checkpoints the collector matched a closed writer census to this exact owner. Typed receiver paths come from the ordinary heap. Continuous registration and abnormal lifetime remain unknown.':
      'Paired attribution is unknown. Inspecting listener objects can execute application getters and omit registrations. Scoped absence requires a complete independently certified owner census and valid paired evidence.';
    pairedEntry = {...proposed.report,mode:meter.work.mode,work:meter.work,originallySelected,
      commonInputBoundBytes:localCtx?2097152:512*1024**2,scope:localCtx?
        localScope :
        'Receiver identities come exclusively from the in-process R11 verifier. Cold charging includes paired graph validation, indexing and path work. Shared-verifier results are a conditional ablation.'};
  }
  const indexesForOwnership=aba?indexes.map(i=>({allIds:i.allIds})):null;
  if(batch?.active())batch.setBaseline(indexes[0].allIds);
  indexes.length = 0; censuses.length = 0; rawCensuses.length = 0; nameCensuses.length = 0; accounting.clear(); global.gc?.();
  const last = points.findLastIndex(point => point.phase === 'back');
  let heap = await readHeap(points[last]); global.gc?.();
  let index = buildIncomingIndex(heap);
  const validatedGraphSize = { nodeCount: index.stats.nodeCount, edgeCount: index.stats.edgeCount };
  const abaProof=aba?await aba.compare(indexesForOwnership):null;
  terminal?.reserveJoin(selection.selectedInstanceCount);
  const availablePathEdges=terminal?candidateLimits.maxTotalPathEdges-terminal.proof.work.charged:aba?candidateLimits.maxTotalPathEdges-aba.work.charged:localWork?candidateLimits.maxTotalPathEdges-localWork.work.charged:candidateLimits.maxTotalPathEdges;
  const paths = searchCandidatePathsWithFallback(heap, index, selection.groups.flatMap(group => group.instances.map(instance => instance.nodeId)), series.rootIds, { maxEdges: availablePathEdges });
  const pathCheckpoint = rankRetention ? { phase: points[last].phase, cycle: points[last].cycle } : null;
  for (const group of selection.groups) for (const instance of group.instances) {
    instance.path = paths.results.get(instance.nodeId);
    if (pathCheckpoint) instance.path.checkpoint = pathCheckpoint;
  }
  const sourceHints = collectCandidateSourceHints(heap, selection.groups.flatMap(group => group.instances), { scripts: series.scripts ?? [] }, index);
  const hintsById = new Map(sourceHints.records.map(record => [record.nodeId, record]));
  for (const group of selection.groups) for (const instance of group.instances) instance.sourceHints = hintsById.get(instance.nodeId);
  index = null; global.gc?.();
  let graphSummary;
  try {
    if (validatedGraphSize.nodeCount > dominatorLimits.maxNodes || validatedGraphSize.edgeCount > dominatorLimits.maxEdges) { const error = Error('Graph exceeds the declared node/edge budget'); error.code = 'dominator-graph-budget'; throw error; }
    let tree = buildDominatorTree(heap, { rootIds: series.rootIds, edgePolicy: 'exclude-weak' });
    for (const group of selection.groups) for (const instance of group.instances) instance.declaredGraph = tree.node(instance.nodeId);
    graphSummary = tree.summary; tree = null;
  } catch (error) {
    if (error.code !== 'dominator-graph-budget') throw error;
    graphSummary = { status: 'incomplete', reason: error.code, message: error.message, ...validatedGraphSize, limits: { maxNodes: dominatorLimits.maxNodes, maxEdges: dominatorLimits.maxEdges } };
    for (const group of selection.groups) for (const instance of group.instances) instance.declaredGraph = { status: 'unavailable', reason: error.code };
  }
  heap = null; global.gc?.();
  const readBoundHeap = async (point, expectedDigest) => {
    if ((await stat(point.path)).size > candidateLimits.maxInputBytes) throw Error('Candidate snapshot exceeds 256 MiB');
    const bytes = await readFile(point.path);
    if (bytes.length > candidateLimits.maxInputBytes) throw Error('Candidate snapshot exceeds 256 MiB');
    if (conditionalInput) { ordinaryWork.heapReads++; ordinaryWork.heapBytes+=bytes.length; }
    if (createHash('sha256').update(bytes).digest('hex') !== expectedDigest) return null;
    return JSON.parse(bytes.toString('utf8'));
  };
  batch?.setPathWork(paths.stats.examinedEdges);
  const singleRanking = rankRetention ? await rankRetentionLeads(points, selection, readHeap, aba?{...series,listenerInventory:undefined}:series, readBoundHeap, batch) : null;
  const terminalResult=terminal?.finish(singleRanking,paths.stats.examinedEdges);
  const batchResult=batch?.finish(singleRanking);
  const retentionRanking = batchResult?.ranking ?? terminalResult?.ranking ?? (pairedWorkflow && !active ? prioritizePair(singleRanking,pairedWorkflow) : singleRanking);
  if (pairedEntry) {
    pairedEntry.ordinaryPreprocessing=ordinaryWork;
    pairedEntry.work.literalEdges = paths.stats.examinedEdges;
    pairedEntry.work.totalGraphWork = pairedEntry.work.charged + paths.stats.examinedEdges;
    pairedEntry.work.withinColdLimit = pairedEntry.work.totalGraphWork <= entryLimits.work;
    if ((pairedEntry.mode === 'cold'||localCtx) && !pairedEntry.work.withinColdLimit) throw Error('Cold entry exceeded its shared work budget');
  }
  const pathIncompleteCount = selection.groups.flatMap(group => group.instances).filter(instance => instance.path.outcome === 'incomplete').length;
  const witnessPathCount = selection.groups.flatMap(group => group.instances).filter(instance => instance.path.witnessPath).length;
  const provenShortestPathCount = selection.groups.flatMap(group => group.instances).filter(instance => instance.path.outcome === 'path-found').length;
  const truncated = selection.omittedGroupCount > 0 || selection.omittedInstanceCount > 0 || pathIncompleteCount > 0 || sourceHints.status === 'incomplete' || graphSummary.status === 'incomplete' || accountingSummaries.some(row => !row.complete);
  return { schemaVersion: '0.1.0', status: truncated ? 'incomplete' : 'completed', capability: 'multiple-growth-candidates',
    ...(rankRetention ? { retentionRanking } : {}),
    ...(batchResult?{batchRetention:batchResult.proof}:{}),
    ...(terminalResult?{terminalReceipts:terminalResult.proof}:{}),
    ...(abaProof?{abaOwnership:finishOwnership(abaProof,singleRanking,paths.stats.examinedEdges)}:{}),
    ...(activeRelease?{activeRelease}:{}),
    ...(pairedEntry ? {pairedEntry, pairedWorkflow, singleArmOrder:singleRanking.ranked.map(i=>i.nodeId),pairedResources:{elapsedMs:pairedWorkflow.work.ms,maxRssKiB:process.resourceUsage().maxRSS}} : {}),
    input: { seriesPath: absolute, identity: { ...series.identity, authority: 'caller-declared; not authenticated' }, points, rootIds: series.rootIds, scriptLabelCount: series.scripts?.length ?? 0 },
    candidateGroupCount: comparison.candidateCount, noncandidateGroupCount: comparison.groups.length - comparison.candidateCount,
    screening: { method: 'continuous-growth-or-repeated-new-identity', unresolvedCandidateCount: comparison.unresolvedCandidateCount, unresolvedDefinition: comparison.unresolvedDefinition, rule: comparison.rule, interpretation: 'Strict growth is retained. Additionally, baseline-absent final-back objects observed in at least two back snapshots form survivor candidates. Stable caches can qualify; none of these classes certifies a defect. Followup count changes and object identity survival are separate facts.' },
    sourceMapping: { ...sourceHints, records: undefined },
    grouping: { method: 'literal-property-prototype-family-v1', nameOnlyCandidateGroupCount: nameComparison.candidateCount, nameOnlyCountScreening: 'legacy-continuous-growth-only; not comparable to the expanded survivor candidate count', points: familyMetadata,
      interpretation: 'Group identity uses one direct property __proto__ edge to an object or closure. Names are display hints. Missing, multiple or non-object targets fall back to name/type; shared prototypes merge. This is not a constructor, realm, source or GC certification. Legacy growth/source commands retain their name grouping.' },
    probeAccounting: { applied: accountingSummaries.length > 0, completeWithinDeclaredSlots: accountingSummaries.length ? accountingSummaries.every(row => row.complete) : null, rawCandidateGroupCount: rawComparison.candidateCount, rawCountScreening: 'legacy-continuous-growth-only; not comparable to the expanded survivor candidate count', points: accountingSummaries,
      authority: 'Collector-reported explicit private slots, bound to the snapshot bytes; not authenticated whole-heap ownership.', effect: 'Only explicitly listed IDs are excluded from candidate counts and instance selection. Raw graph, paths and retained bytes remain unchanged. Same-named business objects remain eligible.' },
    ...selection, completeness: { selectionTruncated: selection.omittedGroupCount > 0 || selection.omittedInstanceCount > 0, sourcePositionsTruncated: sourceHints.status === 'incomplete', pathIncompleteCount, provenShortestPathCount, witnessPathCount, pathUnavailableCount: selection.selectedInstanceCount - provenShortestPathCount - witnessPathCount, paths: 'one bounded literal path per selected instance when available; unproven shortest-distance witnesses remain incomplete', traversal: paths.traversal, examinedEdges: paths.stats.examinedEdges, pathEdgeBudget: availablePathEdges, sharedSearch: { forward: paths.forward, fallback: paths.fallback, limits: paths.limits, forwardStopReason: paths.stopReason } }, graphSummary,
    resources: { elapsedMs: performance.now() - started, maxRssKiB: process.resourceUsage().maxRSS },
    conclusion: { leakVerdict: 'not-determined', sourceLocation: sourceHints.records.some(record => record.hints?.length) ? 'generated-definition-hints-on-literal-path' : 'unknown', retainedSize: graphSummary.status === 'incomplete' ? 'unavailable: dominator graph budget; candidates/paths/source hints are retained' : 'exact for declared literal graph; not V8 GC retained bytes' },
    limits: ['Snapshot prototype-edge families are not JS constructor identity. Shared targets and name fallbacks can merge unrelated instances.', 'Baseline-existing objects that grow internally, one-back-only identities, native-only leaks and budget-excluded groups may be missed.', 'Stable legitimate caches also produce new survivor candidates; business lifetime and expected cleanup remain external evidence.', 'Snapshot IDs are comparable only under the supplied same-isolate declaration. Keep inputs immutable while analysis runs.', 'Explicit weak edges are excluded; ephemeron, native and shortcut semantics are not inferred by this command.', 'Generated definition hints on a retaining path are not allocation stacks, original-source positions, retaining writes or certified repair lines.', 'Per-object retained bytes overlap and must not be summed.'] };
}
