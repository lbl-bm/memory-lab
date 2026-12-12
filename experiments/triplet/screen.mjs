import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { censusCandidateFamilies } from '../../src/candidate-families.mjs';
import { candidateLimits as limits } from '../../src/candidates.mjs';
import { searchCandidatePathsWithFallback } from '../../src/candidate-paths.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { sha256 } from '../../src/heap-identity.mjs';
import { openOwnership } from '../../src/ownership.mjs';

// This is a triplet adapter, not the original multi-return growth ranking.
// Never duplicate points or confuse a mounted target with a closed view.
const [manifest, path, flag, sidecar] = process.argv.slice(2);
const { identity, points, rootIds } = JSON.parse(readFileSync(manifest));
assert.equal(identity.asserted, true);
assert.equal(identity.kind, 'same-isolate');
assert.equal(points.length, 3);
assert.ok(['target', 'back'].includes(points[1].phase));
assert.equal(points[0].phase, 'baseline');
assert.equal(points[2].phase, 'followup');
assert.deepEqual(rootIds, [1]);
if (flag) assert.ok(flag === '--ownership' && sidecar);
const owner = sidecar && await openOwnership(sidecar, identity.epochId, points);
const indexes = [];
let final;
for (const p of points) {
  const raw = readFileSync(resolve(dirname(manifest), p.path));
  assert.ok(raw.length <= limits.maxInputBytes);
  p.sha256 = sha256(raw);
  const heap = JSON.parse(raw);
  const index = censusCandidateFamilies(heap, { collectIds: true });
  indexes.push(index);
  owner?.observe(p, heap);
  if (p === points[2]) final = heap;
}
assert.equal(new Set(points.map(p => p.sha256)).size, 3);
const [b, t, f] = indexes;
const candidates = [];
for (const [familyKey, ids] of f.byGroup) {
  const survivors = [...ids].filter(id => !b.allIds.has(id) && t.allIds.has(id)).sort((x, y) => x - y);
  if (survivors.length) candidates.push({ familyKey, name: f.groups.get(familyKey).name, survivors });
}
candidates.sort((a, b) => b.survivors.length - a.survivors.length ||
  a.name.localeCompare(b.name) || a.familyKey.localeCompare(b.familyKey));
const groups = candidates.slice(0, limits.maxGroups).map(g => ({
  familyKey: g.familyKey, name: g.name, count: g.survivors.length, instances: []
}));
const ids = [];
for (let n = 0; n < limits.maxInstancesPerGroup; n++) {
  for (const [i, group] of groups.entries()) {
    const id = candidates[i].survivors[n];
    if (id === undefined || ids.length >= limits.maxInstances) continue;
    ids.push(id);
    group.instances.push({ nodeId: id });
  }
}
const graph = buildIncomingIndex(final);
const paths = ids.length ? searchCandidatePathsWithFallback(final, graph, ids, rootIds,
  { maxEdges: limits.maxTotalPathEdges }) : null;
for (const group of groups) for (const row of group.instances) {
  const record = paths.results.get(row.nodeId);
  const route = record.path ?? record.witnessPath;
  row.outcome = record.outcome;
  row.edges = route?.edges.map(e => [e.source.id, e.type, e.nameOrIndex, e.target.id]);
}
const ownership = owner?.finish({ candidates }, indexes);
const result = { inputs: points.map(p => p.sha256), totalFamilies: candidates.length,
  survivorCount: candidates.reduce((n, c) => n + c.survivors.length, 0),
  limited: candidates.length > groups.length || groups.some(g => g.count > g.instances.length),
  groups, ownership };
writeFileSync(path, JSON.stringify(result) + '\n', { flag: 'wx' });
