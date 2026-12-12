import { buildIncomingIndex } from './incoming-index.mjs';

const positive = n => Number.isSafeInteger(n) && n > 0;

// A single overwritten slot can keep the latest expired generation forever
// while all family counts stay flat. Verify each generation independently.
export function openProperties({ value, sha256 }, epochId, points) {
  const checkpoints = value.checkpoints;
  let reason = null;
  const observations = [];
  let previousSequence = 0;
  if (value.schemaVersion !== '0.1.0' || typeof epochId !== 'string' || !epochId || value.epochId !== epochId ||
      points.at(-1).phase !== 'followup' || !Array.isArray(checkpoints) || checkpoints.length !== points.length)
    reason = 'unbound-capture';
  else if (value.authority !== 'asserted' || typeof value.statement !== 'string' || !value.statement.trim())
    reason = 'missing-contract';
  return {
    observe(point, heap) {
      if (reason) return;
      const p = checkpoints[points.indexOf(point)];
      if (point.phase !== p?.phase || point.cycle !== p.cycle || !point.sha256 || point.sha256 !== p.sha256) {
        reason = 'snapshot-mismatch'; return;
      }
      if (!Array.isArray(p.slots) || p.slots.length > 128 || !Number.isSafeInteger(p.sequence) ||
          p.sequence < previousSequence || p.slots.some(r => !r || typeof r !== 'object')) {
        reason = 'invalid-ledger'; return;
      }
      previousSequence = p.sequence;
      if (point.phase === 'baseline') return;
      const index = buildIncomingIndex(heap), current = [];
      let remaining = 100000;
      for (const r of p.slots) {
        const row = { scope: r.scope, key: r.key, holder: r.holder, node: r.node, added: r.added,
          end: r.end, frames: r.frames, cycle: p.cycle, status: 'unknown' };
        current.push(row);
        if (!positive(r.holder) || typeof r.key !== 'string' || !r.key || typeof r.scope !== 'string' || !r.scope ||
            [r.frames, r.releaseFrames].some(frames => frames !== undefined && (!Array.isArray(frames) ||
              frames.length > 16 || !frames.every(s => typeof s === 'string' && s.length <= 4096))) ||
            !positive(r.added) || r.added > p.sequence) continue;
        if (r.release === 'shared' && r.end === null) { row.status = 'shared'; continue; }
        if (r.release !== 'at-end' || !positive(r.end) || r.end <= r.added || r.end > p.sequence) continue;
        if (positive(r.removed) && r.removed > r.added && r.removed <= p.sequence && !r.node) {
          row.status = r.removed <= r.end ? 'released' : 'replaced-late';
          row.releaseFrames = r.releaseFrames; continue;
        }
        if (r.removed !== null || !positive(r.node) || !remaining ||
            p.slots.some(other => other !== r && ((other.node === r.node && other.scope !== r.scope) ||
              (other.holder === r.holder && other.key === r.key && other.removed === null)))) continue;
        try {
          const node = index.describeNode(r.node);
          if (node.type !== 'object') continue;
          for (const edge of index.incomingEdges(r.node)) {
            if (!remaining) break;
            remaining--;
            if (edge.type === 'property' && edge.source.id === r.holder && edge.nameOrIndex === r.key) {
              row.status = 'retained-after-end'; row.name = node.name; row.edgeIndex = edge.edgeIndex; break;
            }
          }
        } catch (error) { if (error.code !== 'target-not-found') throw error; }
      }
      observations.push(current);
    },
    finish(comparison, indexes) {
      const base = { evidenceSha256: sha256, adapter: value.adapter, findings: [], firstEvidence: null };
      if (reason) return { ...base, status: 'unknown', reason };
      const decisions = observations.at(-1), counts = {};
      if (!decisions.length) return { ...base, status: 'unknown', reason: 'no-recorded-properties' };
      for (const r of decisions) counts[r.status] = (counts[r.status] ?? 0) + 1;
      for (const slot of decisions.filter(r => r.status === 'retained-after-end')) {
        const rows = observations.slice(0, -1).map(batch => batch.find(r => r.status === 'retained-after-end' &&
          r.holder === slot.holder && r.key === slot.key)).filter(Boolean);
        const last = rows.at(-1);
        if (last?.cycle !== slot.cycle || last.node !== slot.node || last.scope !== slot.scope ||
            last.added !== slot.added || last.end !== slot.end || new Set(rows.map(r => r.scope)).size < 2 ||
            new Set(rows.map(r => r.node)).size < 2 || rows.some(r => indexes[0].allIds.has(r.node))) continue;
        const rank = comparison.candidates.findIndex(g => indexes.at(-2).byGroup.get(g.familyKey)?.has(slot.node) &&
          indexes.at(-1).byGroup.get(g.familyKey)?.has(slot.node)) + 1;
        base.findings.push({ baselineRank: rank || null, rows, followup: slot });
      }
      const lead = base.findings[0];
      if (lead) base.firstEvidence = { priority: 1, baselineRank: lead.baselineRank, receiver: lead.followup.name,
        basis: 'Different expired objects in one persistent property. Latest direct edge rechecked at followup.',
        closedScopes: new Set(lead.rows.map(r => r.scope)).size, holderId: lead.followup.holder, property: lead.followup.key,
        receiverId: lead.followup.node, registration: lead.followup.frames?.slice(0, 2), detail: 'ownership.findings[0]' };
      return { ...base, status: counts.unknown || (!lead && counts['retained-after-end']) ? 'partial' : 'evaluated',
        counts, decisions, interpretation: 'A direct property and declared scope deadline support investigation. No universal leak or repair verdict.' };
    }
  };
}
