import { fixture } from '../../test/helpers/incoming-oracle.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchCandidatePathsWithFallback } from '../../src/candidate-paths.mjs';

const nodes = Array.from({ length: 133 }, (_, i) => ({ id: i + 1, name: 'node-' + i }));
const edges = [
  ...Array.from({ length: 32 }, (_, i) => ({ from: 1, to: i + 4, type: 'weak', name: 'rootNoise' + i })),
  { from: 1, to: 3, type: 'property', name: 'direct' },
  ...Array.from({ length: 130 }, (_, i) => ({ from: i + 4, to: 2, type: 'weak', name: 'incomingNoise' + i })),
];
const heap = fixture(nodes, edges);
const index = buildIncomingIndex(heap);
for (const order of [[2, 3], [3, 2]]) {
  const yielded = {};
  const observed = {
    ...index,
    *incomingEdges(id) {
      for (const edge of index.incomingEdges(id)) {
        yielded[id] = (yielded[id] ?? 0) + 1;
        yield edge;
      }
    },
  };
  const result = searchCandidatePathsWithFallback(heap, observed, order, [1], { maxEdges: 128 });
  const outcomes = order.map(id => {
    const row = result.results.get(id);
    return [id, row.outcome, row.stopReason];
  });
  console.log(JSON.stringify({
    order, degree: [index.incomingCount(2), index.incomingCount(3)], outcomes,
    charged: result.stats.examinedEdges, forward: result.forward.examinedEdges,
    reverse: result.fallback.examinedEdges, yielded, searches: result.fallback.searches,
  }));
}
