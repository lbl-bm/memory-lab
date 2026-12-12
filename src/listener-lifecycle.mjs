import { readBoundJson, sha256 } from './heap-identity.mjs';

const idOk = value => Number.isSafeInteger(value) && value > 0;
const tuple = r => [r.targetId, r.type, r.callbackId, r.capture];
const sameTuple = (a, b) => tuple(a).every((value, i) => value === tuple(b)[i]);

// The site id binds the operation and offsets to the collector's source. As in
// resource-heap, a hash checks consistency, not the truth of the collector.
function locate(evidence, siteId, operation) {
  const { registry, source } = evidence;
  const site = registry.sites.find(s => s.id === siteId);
  if (!site || site.operation !== operation || !Number.isSafeInteger(site.start) || site.start < 0 ||
      !idOk(site.end) || site.start >= site.end || site.end > source.length) return null;
  const { filename, sourceSha256 } = registry;
  const id = sha256(JSON.stringify([filename, sourceSha256, site.start, site.end, operation])).slice(0, 24);
  if (id !== siteId) return null;
  const lines = source.slice(0, site.start).split(/\r\n?|\n|\u2028|\u2029/);
  return { filename, line: lines.length, column: lines.at(-1).length + 1, operation };
}

function checkBinding(e, epochId, points) {
  const o = e?.observation;
  if (e?.schemaVersion !== '0.1.0' || o?.adapter !== 'browser-resources' ||
      typeof epochId !== 'string' || !epochId || o.epochId !== epochId ||
      !Array.isArray(e.snapshotSha256) || points.length !== e.snapshotSha256.length ||
      points.some((p, i) => !p.sha256 || p.sha256 !== e.snapshotSha256[i])) return 'capture-mismatch';
  if (points.at(-1).phase !== 'followup' || !Array.isArray(o.events) || o.events.length > 2048 ||
      o.events.some((event, i) => event?.sequence !== i + 1) ||
      !Number.isSafeInteger(e.lastBackSequence) || e.lastBackSequence < 0 || e.lastBackSequence > o.events.length ||
      !Array.isArray(o.resources) || o.resources.length > 512 ||
      new Set(o.resources.map(r => r.id)).size !== o.resources.length ||
      o.coverage?.completeWithinScope !== true || o.coverage.dropped !== 0 || o.coverage.unsupported !== 0)
    return 'incomplete-observation';
  if (e.contract?.authority !== 'asserted' || e.contract.expectation !== 'release-at-scope-end' ||
      typeof e.contract.statement !== 'string' || !e.contract.statement.trim()) return 'unknown-deadline';
  if (typeof e.source !== 'string' || !e.registry?.filename || e.registry.sourceSha256 !== sha256(e.source) ||
      !Array.isArray(e.registry.sites) || e.registry.sites.length > 512 ||
      e.registry.skipped?.length !== 0) return 'unbound-source';
  return null;
}

// Only use the original, raw-edge-validated candidate path. A different or
// shorter route that misses this registration cannot support a promotion.
function ownerPath(groups, e, r, claim) {
  const keys = [r.targetId, r.wrapperId, r.callbackId, claim.ownerId];
  const ids = keys.map(key => e.lastBackIds?.[key]);
  if (keys.some((key, i) => !key || !idOk(ids[i]) || ids[i] !== e.followupIds?.[key]) ||
      new Set(ids).size !== new Set(keys).size) return null;
  const [target, wrapper, callback, owner] = ids;
  for (const [index, group] of groups.entries()) {
    const instance = group.instances.find(row => row.nodeId === owner && row.followup === 'present');
    const path = instance?.path?.path ?? instance?.path?.witnessPath;
    if (!path || !instance.sourceHints?.coverage?.pathValidated ||
        path.edges.some(edge => ['weak', 'shortcut'].includes(edge.type) || /WeakMap/.test(edge.nameOrIndex))) continue;
    const nodes = path.nodes.map(node => node.id);
    const start = nodes.indexOf(target), wrapped = nodes.indexOf(wrapper), invoked = nodes.indexOf(callback);
    if (start < 0 || wrapped <= start || invoked <= wrapped || nodes.at(-1) !== owner) continue;
    return { baselineRank: index + 1, nodeId: owner, target, wrapper, callback,
      edges: path.edges.slice(start).map(edge => ({ from: edge.source.id, type: edge.type, name: edge.nameOrIndex, to: edge.target.id })) };
  }
  return null;
}

function assess(e, r, groups) {
  const o = e.observation;
  const events = o.events.filter(event => event.resourceId === r.id);
  const added = events.filter(event => event.operation === 'addEventListener');
  const claims = events.filter(event => event.operation === 'listener-owner');
  const releases = events.filter(event => ['removeEventListener', 'automatic-release'].includes(event.operation));
  const registration = locate(e, r.registrationSiteId, 'addEventListener');
  const row = { resourceId: r.id, identity: tuple(r), registration, registrationSequence: added[0]?.sequence };
  const unknown = reason => ({ ...row, status: 'unknown', reason });
  if (r.stateCertain !== true || !registration || typeof r.capture !== 'boolean' ||
      typeof r.type !== 'string' || !r.targetId || !r.callbackId || !r.wrapperId ||
      added[0]?.outcome !== 'registered' || added[0].siteId !== r.registrationSiteId) return unknown('uncertain-registration');
  if (added.length !== 1 || claims.length !== 1) return unknown('ambiguous-ownership');
  const claim = claims[0];
  if (!sameTuple(claim, r) || claim.sequence <= added[0].sequence || !claim.scopeId ||
      !o.declarations?.some(d => d.label === claim.scopeId && d.objectId === claim.ownerId && d.role === 'target'))
    return unknown('unbound-owner');
  row.scopeId = claim.scopeId;
  if (claim.ownership !== 'exclusive') return unknown('shared-or-unknown-scope');
  const ends = o.events.filter(event => event.operation === 'listener-scope-ended' && event.scopeId === claim.scopeId);
  if (ends.length !== 1 || ends[0].sequence <= claim.sequence || ends[0].sequence > e.lastBackSequence)
    return unknown('unobserved-scope-end');
  row.endSequence = ends[0].sequence;
  const fires = events.filter(event => event.operation === 'listener-fired');
  if (fires.length !== r.fires || fires.some(event => event.sequence <= added[0].sequence)) return unknown('inconsistent-fires');
  if (r.state === 'released') {
    const release = releases[0];
    if (releases.length !== 1 || release.sequence <= claim.sequence || release.reason !== r.endedBy ||
        release.state !== 'released' || release.sequence > row.endSequence) return unknown('uncertain-or-late-release');
    const site = locate(e, r.releaseSiteId, 'removeEventListener');
    const matched = release.operation === 'removeEventListener' && release.reason === 'removeEventListener' &&
      site && release.siteId === r.releaseSiteId;
    const automatic = release.operation === 'automatic-release' &&
      ((release.reason === 'abort-signal-observed' && r.signalId) ||
       (release.reason === 'once-before-callback' && r.once && fires.length === 1 && fires[0].sequence === release.sequence + 1));
    if ((!matched && !automatic) || fires.some(event => event.sequence > release.sequence && r.endedBy !== 'once-before-callback'))
      return unknown('inconsistent-release');
    return { ...row, status: 'released', reason: r.endedBy, release: site, releaseSequence: release.sequence };
  }
  // Native abort can cause a source-less remove after the confirmed release.
  // Unattributed operations still prevent promoting an active registration.
  if (o.coverage.unknownSourceCalls !== 0 || r.state !== 'active' || r.endedBy || releases.length || r.once !== false ||
      o.resources.some(other => other !== r && other.kind === 'listener' && other.state === 'active' && sameTuple(other, r)))
    return unknown('uncertain-active-state');
  const fired = fires.find(event => event.sequence > e.lastBackSequence);
  if (!fired) return unknown('no-post-close-invocation');
  row.firedSequence = fired.sequence;
  const path = ownerPath(groups, e, r, claim);
  if (!path) return unknown('no-matching-survivor-path');
  return { ...row, status: 'active-after-scope', path };
}

export function rankListenerEvidence(evidence, epochId, points, groups) {
  const reason = checkBinding(evidence, epochId, points);
  const listeners = reason ? [] : evidence.observation.resources.filter(r => r.kind === 'listener').map(r => assess(evidence, r, groups));
  const supported = new Set(listeners.filter(r => r.status === 'active-after-scope').map(r => r.path.baselineRank));
  const ranking = groups.map((group, i) => ({ baselineRank: i + 1, familyKey: group.familyKey, name: group.name, supported: supported.has(i + 1) }));
  ranking.sort((a, b) => Number(b.supported) - Number(a.supported) || a.baselineRank - b.baselineRank);
  const summary = { status: reason || !listeners.length ? 'unknown' : 'evaluated', reason: reason ?? (listeners.length ? null : 'no-listeners'),
    supportedGroups: supported.size, unknownListeners: listeners.filter(row => row.status === 'unknown').length,
    releasedListeners: listeners.filter(row => row.status === 'released').length };
  return { summary, listeners, ranking: ranking.map((row, i) => ({ ...row, rank: i + 1 })),
    interpretation: 'Experimental priority within the original selection only. Trusts the collector, asserted exclusive scope and end deadline. The last-back path excludes explicit weak edges. A later invocation supports investigation, not a proven leak or a unique GC root.' };
}

export async function analyzeListenerEvidence(path, epochId, points, groups) {
  const file = await readBoundJson(path, 4 * 1024 ** 2);
  return { evidenceSha256: file.sha256, ...rankListenerEvidence(file.value, epochId, points, groups) };
}
