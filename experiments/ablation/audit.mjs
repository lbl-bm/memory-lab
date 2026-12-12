// Post-hoc explanations. Neither the heap projection nor the selector imports this file.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { searchReversePaths } from '../../src/reverse-paths.mjs';
import { project } from './graph.mjs';

function explain(heap, subjects, phase) {
  const graph = buildIncomingIndex(heap);
  const filtered = {
    describeNode: graph.describeNode, incomingCount: graph.incomingCount,
    *incomingEdges(id) {
      for (const e of graph.incomingEdges(id))
        if (!String(e.nameOrIndex).includes('pair in WeakMap')) yield e;
    }
  };
  function trace(index, root, id) {
    try {
      const q = searchReversePaths(index, id, { rootIds: [root], edgePolicy: 'exclude-weak' });
      return q.path ? q.path.edges.map(e => [e.source.id, e.type, e.nameOrIndex, e.target.id]) : q.outcome;
    } catch (e) {
      if (e.code === 'target-not-found' || e.code === 'root-not-found') return e.code;
      throw e;
    }
  }
  const rows = {};
  for (const [scope, { receiver, victim }] of Object.entries(subjects)) {
    if (phase === 'O' || phase === 'S' && scope === 'b') continue;
    const raw = trace(graph, 1, receiver);
    rows[scope] = { root: trace(filtered, 1, receiver),
      pairOnFirstPath: Array.isArray(raw) && raw.some(e => String(e[2]).includes('pair in WeakMap')),
      downstream: trace(filtered, receiver, victim), victim: trace(filtered, 1, victim) };
  }
  return rows;
}

export function audit(folder) {
  const record = JSON.parse(readFileSync(join(folder, 'results.json')));
  const audit = {};
  for (const { stages, oracle, arm, kind } of record.trials) {
    const base = kind + '-' + arm;
    const views = audit[base] = {};
    for (const [phase, prediction] of Object.entries(stages)) {
      const bytes = readFileSync(join(folder, base, phase + '.heapsnapshot'));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), prediction.sha256);
      assert.equal(bytes.length, prediction.bytes);
      const heap = JSON.parse(bytes);
      assert.deepEqual(JSON.parse(JSON.stringify(project(heap, prediction.rows))), prediction.facts);
      if (phase !== 'O') views[phase] = explain(heap, oracle.subjects, phase);
    }
  }
  const path = join(folder, 'paths.json');
  writeFileSync(path, JSON.stringify(audit) + '\n', { flag: 'wx' });
  return path;
}
if (import.meta.main) console.log(audit(process.argv[2]));
