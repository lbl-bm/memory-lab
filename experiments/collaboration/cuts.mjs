import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { sha256 } from '../../src/heap-identity.mjs';
import { buildIncomingIndex } from '../../src/incoming-index.mjs';
import { inspectFindings } from '../../src/ownership-cut.mjs';

const read = file => JSON.parse(readFileSync(file));
function inspect(folder, brief = false) {
  const series = read(join(folder, 'series.json')), last = series.points.at(-1);
  assert.equal(last.phase, 'followup');
  const bytes = read(join(folder, 'report.json')).artifacts.find(a => a.phase === 'followup').bytes;
  const raw = readFileSync(join(folder, last.path));
  assert.equal(raw.length, bytes);
  const digest = sha256(raw);
  const reports = readdirSync(folder).filter(f => f.startsWith('candidates-'))
    .map(f => read(join(folder, f, 'candidates.json')).ownership).filter(Boolean);
  const output = { followupSha256: digest, rootIds: series.rootIds };
  let index;
  for (const name of ['owners', 'wrong-deadline']) {
    const file = join(folder, name + '.json');
    if (!existsSync(file)) continue;
    const sidecar = read(file);
    assert.equal(sidecar.epochId, series.identity.epochId);
    assert.equal(sidecar.checkpoints.at(-1).sha256, digest);
    const hash = sha256(readFileSync(file));
    const matches = reports.filter(r => r.evidenceSha256 === hash);
    assert.ok(matches.length, 'Missing candidate report for ' + name);
    const findings = matches[0].findings;
    for (const r of matches) assert.deepEqual(r.findings, findings);
    if (findings.length) index ??= buildIncomingIndex(JSON.parse(raw));
    if (brief) {
      const first = matches[0].firstEvidence;
      const checks = inspectFindings(index, series.rootIds, findings.slice(0, 1)).map(row => {
        const result = row.conditional?.result ?? 'unknown';
        const path = result === 'alternate-without-pairs' ? row.conditional.alternate ?? row.alternate : [];
        return { receiverId: row.receiverId, edgeTarget: row.edge?.[3], result,
          checkedPairs: row.conditional?.pairs.length,
          otherPathTail: path.length ? path.slice(-4).map(e => e[2]) : undefined };
      });
      return { status: matches[0].status, reason: matches[0].reason, lead: first ?? null, checks,
        remainingFindings: Math.max(0, findings.length - 1),
        limit: 'Conditional graph only. Verify alternate owners and actual cleanup before inferring a repair.' };
    }
    output[name] = inspectFindings(index, series.rootIds, findings);
  }
  return output;
}

const runs = process.argv.slice(2).filter(a => a !== '--');
assert.ok(runs.length, 'Supply one or more benchmark output directories');
if (runs[0] === '--brief') {
  assert.equal(runs.length, 2, 'Supply one capture folder');
  assert.ok(existsSync(join(runs[1], 'owners.json')), 'Missing owners.json');
  console.log(JSON.stringify(inspect(resolve(runs[1]), true)));
} else {
  const output = runs.map(dir => {
    const root = resolve(dir);
    return { before: inspect(join(root, 'before')), fixed: inspect(join(root, 'fixed')) };
  });
  console.log(JSON.stringify({ edgePolicy: 'exclude-weak', interpretation:
    'result uses literal edges. conditional.result tests an upper bound on reachability after corroborating WeakMap pairs. Both depend on declared roots and neither implies GC behavior or a safe edit.', runs: output }, null, 2));
}
