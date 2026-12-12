import { createHash } from 'node:crypto';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchReversePaths } from '../../src/reverse-paths.mjs';
import { querySingleEdge } from '../../src/ownership-cut.mjs';

const pack = e => [e.source.id, e.type, e.nameOrIndex, e.target.id];
const key = data => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);
const validId = n => Number.isSafeInteger(n) && n > 0;

export function project(heap, rows) {
  const graph = buildIncomingIndex(heap);
  const { node_fields: nf, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
  const nw = nf.length, ew = ef.length, types = et[ef.indexOf('type')];
  const starts = new Uint32Array(graph.stats.nodeCount + 1);
  for (let i = 0; i < graph.stats.nodeCount; i++)
    starts[i + 1] = starts[i] + heap.nodes[i * nw + nf.indexOf('edge_count')];

  function unique(id, kind, name) {
    const at = graph.describeNode(id).nodeIndex;
    if (starts[at + 1] - starts[at] > 2048) return null;
    let value = null;
    for (let i = starts[at]; i < starts[at + 1]; i++) {
      if (types[heap.edges[i * ew + ef.indexOf('type')]] !== kind ||
          heap.strings[heap.edges[i * ew + ef.indexOf('name_or_index')]] !== name) continue;
      if (value !== null) return null;
      value = heap.nodes[heap.edges[i * ew + ef.indexOf('to_node')] + nf.indexOf('id')];
    }
    return value;
  }

  function proof(r) {
    if (!r.active || r.ambiguous || !validId(r.holder) || !validId(r.resource)) return null;
    let chain, cut;
    if (r.kind === 'property') {
      if (unique(r.holder, 'property', r.op) !== r.resource) return null;
      cut = [r.holder, 'property', r.op, r.resource];
      chain = [cut];
    } else {
      const cb = r.resource;
      if (graph.describeNode(cb).type !== 'closure' || rows.some(o => o !== r && o.active && o.resource === cb)) return null;
      const route = searchReversePaths(graph, r.kind === 'set' ? cb : r.entry,
        { rootIds: [r.holder], edgePolicy: 'exclude-weak', maxDepth: 6, maxNodes: 2048, maxEdges: 10000 }).path;
      if (!route) return null;
      chain = route.edges.map(pack);
      if (r.kind === 'set') {
        if (chain.length !== 5 || chain[0][2] !== '_observers' || route.nodes[1].name !== 'Map' ||
            route.nodes[3].name !== 'Set' || route.nodes[3].id !== r.set || chain.slice(1).some((e, i) =>
              e[1] !== 'internal' || (i % 2 ? !/^\d+$/.test(e[2]) : e[2] !== 'table'))) return null;
        cut = chain[4];
      } else {
        if (chain[0]?.[2] !== '_eventListeners' || chain[1]?.[2] !== r.op ||
            unique(r.entry, 'property', 'callback') !== r.wrapper ||
            unique(r.wrapper, 'property', 'objectReference') !== cb) return null;
        cut = [r.entry, 'property', 'callback', r.wrapper];
        chain.push(cut, [r.wrapper, 'property', 'objectReference', cb]);
      }
      const ctx = unique(cb, 'internal', 'context'), receiver = ctx && unique(ctx, 'context', 'this');
      if (!receiver || graph.describeNode(receiver).type !== 'object') return null;
      chain.push([cb, 'internal', 'context', ctx], [ctx, 'context', 'this', receiver]);
    }
    const receiver = chain.at(-1)[3];
    const q = querySingleEdge(graph, [1], receiver, cut);
    const other = q.conditional?.alternate ?? q.alternate;
    const group = r.frames?.length ? key([r.kind, r.op, r.frames]) : null;
    return { token: r.token, group, kind: r.kind, op: r.op, frames: r.frames,
      holder: r.holder, receiver, resource: r.resource, chain, cut, literal: q.result,
      result: q.conditional?.result ?? 'unknown', pairs: q.conditional?.pairs,
      alternative: q.conditional?.result === 'alternate-without-pairs' ? other : undefined };
  }
  return rows.map(proof).filter(Boolean);
}
