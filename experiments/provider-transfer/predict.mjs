import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from '../../src/heap-identity.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchReversePaths } from '../../src/reverse-paths.mjs';

const compact = e => [e.source.id, e.type, e.nameOrIndex, e.target.id];
function witnesses(heap, event, bornBefore) {
  const { node_fields: nf, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
  const graph = buildIncomingIndex(heap);
  const nw = nf.length, ew = ef.length, types = et[ef.indexOf('type')];
  const starts = new Uint32Array(graph.stats.nodeCount + 1);
  for (let i = 0; i < graph.stats.nodeCount; i++) starts[i + 1] = starts[i] + heap.nodes[i * nw + nf.indexOf('edge_count')];
  function children(id, type) {
    const at = graph.describeNode(id).nodeIndex, result = [];
    if (starts[at + 1] - starts[at] > 512) return result;
    for (let i = starts[at]; i < starts[at + 1]; i++) {
      if (types[heap.edges[i * ew + ef.indexOf('type')]] !== type) continue;
      const name = heap.strings[heap.edges[i * ew + ef.indexOf('name_or_index')]];
      const child = graph.describeNode(heap.nodes[heap.edges[i * ew + ef.indexOf('to_node')] + nf.indexOf('id')]);
      result.push({ name, child });
    }
    return result;
  }
  const facts = [];
  for (const r of event.entries) {
    const owner = event.scopes.find(s => s.key === r.scope);
    if (!owner || owner.shared || !owner.end || owner.end > event.seq ||
      r.at <= owner.start || r.at >= owner.end || r.ambiguous || r.removed || !r.active ||
      !r.callback || !r.impl || !r.wrapper || !r.entry ||
      event.entries.some(o => o !== r && o.callback === r.callback)) continue;
    const path = searchReversePaths(graph, r.entry, { rootIds: [r.impl], edgePolicy: 'exclude-weak',
      maxNodes: 2048, maxEdges: 10000, maxDepth: 6 }).path;
    if (!path || path.edges[0]?.nameOrIndex !== '_eventListeners' || path.edges[1]?.nameOrIndex !== r.type ||
        !children(r.entry, 'property').some(e => e.name === 'callback' && e.child.id === r.wrapper) ||
        !children(r.wrapper, 'property').some(e => e.name === 'objectReference' && e.child.id === r.callback)) continue;
    const contexts = children(r.callback, 'internal').filter(e => e.name === 'context');
    if (contexts.length !== 1) continue;
    const context = contexts[0].child.id;
    for (const { name, child } of children(context, 'context')) {
      if (child.type !== 'object' || bornBefore.has(child.id)) continue;
      facts.push({ registration: r.id, receiver: child.id, class: child.name, callback: r.callback,
        scope: r.scope, ended: owner.end, event: r.type, host: r.target, site: r.site,
        edges: [...path.edges.map(compact), [r.entry, 'property', 'callback', r.wrapper],
          [r.wrapper, 'property', 'objectReference', r.callback],
          [r.callback, 'internal', 'context', context], [context, 'context', name, child.id]] });
    }
  }
  return facts;
}

export function predict(folder) {
  const series = JSON.parse(readFileSync(join(folder, 'series.json')));
  const events = JSON.parse(readFileSync(join(folder, 'events.json')));
  assert.equal(series.identity.epochId, events.epochId);
  assert.deepEqual(series.points.map(p => p.phase), ['baseline', 'target', 'followup']);
  const before = new Set(), batches = [];
  for (const [i, p] of series.points.entries()) {
    const raw = readFileSync(join(folder, p.path)), checkpoint = events.checkpoints[i];
    assert.equal(sha256(raw), checkpoint.sha256);
    assert.equal(checkpoint.phase, p.phase);
    const heap = JSON.parse(raw);
    if (i === 0) {
      const fields = heap.snapshot.meta.node_fields;
      for (let j = fields.indexOf('id'); j < heap.nodes.length; j += fields.length) before.add(heap.nodes[j]);
    } else batches.push(witnesses(heap, checkpoint.observation, before));
  }
  function choose(ledger, redact = false) {
    if (ledger.authority !== 'asserted' || !ledger.statement) return [];
    const [a, b] = batches, groups = new Map();
    for (const r of b) {
      const t = a.find(x => x.registration === r.registration && x.receiver === r.receiver &&
        x.callback === r.callback && x.scope === r.scope && x.ended === r.ended && x.event === r.event);
      if (!t || b.some(x => x.scope !== r.scope && x.receiver === r.receiver)) continue;
      const key = JSON.stringify(redact ? [r.host, r.event] : [r.host, r.event, r.site]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...r, site: redact ? null : r.site, targetEdges: t.edges });
    }
    const count = rows => new Set(rows.map(r => r.scope)).size;
    return [...groups.values()].filter(rows => count(rows) > 1 && new Set(rows.map(r => r.receiver)).size > 1)
      .sort((x, y) => count(y) - count(x) || x[0].registration - y[0].registration);
  }
  const groups = choose(events);
  const stripped = choose(events, true).flat().map(r => r.receiver);
  const withheld = choose({ ...events, authority: 'unknown' }).length;
  const order = [...new Set(groups.flat().map(r => r.registration))];
  return { status: groups.length ? 'review' : 'abstain', groups, order, stripped, withheld };
}
