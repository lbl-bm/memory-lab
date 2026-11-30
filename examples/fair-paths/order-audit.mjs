// Evaluation-only import in a disposable git archive, never loaded by stock CLI.
import { writeFileSync } from 'node:fs';
import { searchCandidatePathsWithFallback as search } from './candidate-paths.mjs';
export function searchCandidatePathsWithFallback(heap, index, targetIds, roots, limits) {
  const order = process.env.MEMORY_LAB_TEST_ORDER;
  const ids = order === 'reverse' ? targetIds.slice().reverse() :
    order === 'rotate-left-1' ? [...targetIds.slice(1), ...targetIds.slice(0,1)] : targetIds;
  const first = new Map(), yielded = new Map();
  for (const id of targetIds) first.set(id,index.incomingCount(id));
  let count = 0;
  const observed = {...index, *incomingEdges(id) {
    for (const edge of index.incomingEdges(id)) {
      count++;
      if (first.has(id)) yielded.set(id, (yielded.get(id) ?? 0) + 1);
      yield edge;
    }
  }};
  const result = search(heap, observed, ids, roots, limits);
  writeFileSync(process.env.MEMORY_LAB_TEST_AUDIT, JSON.stringify({order, input:ids, degrees:Object.fromEntries(first),
    visitsAtSelectedNodes:Object.fromEntries(yielded), actualReverse:count, actualTotal:count+result.forward.examinedEdges,
    charged:result.stats.examinedEdges}), {flag:'wx'});
  return result;
}
