// Known calibration only. The answer key is used after the neutral ranking.
export function checkChain(row, expectedFile) {
  const { live, cycles, evidence, sources, journal } = row;
  const reasons = [];
  const [warm, ...returns] = cycles;
  const split = returns.map(c => c.ids[1]);
  const old = row.side === 'before';
  if (live.join() !== (old ? [...warm.ids, ...split] : [warm.ids[0]]).join() ||
      !row.actions || !row.sibling || split.length !== 3) reasons.push('control-mismatch');
  if (journal.at !== 'followup' || journal.errors || journal.rows.length !== split.length + 2) reasons.push('missing-boundary');
  if (evidence.top.some(g => g.instances.some(i => !split.includes(i.label))) || (!old && evidence.top.length)) {
    reasons.push('blamed-control');
  }
  const targets = [];
  for (const label of split) {
    const item = journal.rows.find(t => t.label === label);
    const outcome = evidence.outcomes.find(t => t.label === label);
    const links = item?.links ?? [];
    const owner = links.find(l => outcome?.ownerEnds?.includes(l.seq) && sources[l.site]?.file === expectedFile &&
      sources[l.ends.parent?.site]?.file === expectedFile);
    const subscriber = links.find(l => l.kind === 'subscription' && l.ids.parent === item.identity &&
      l.atWatch === 'present' && l.path.length && l.phase === item.phase && sources[l.site]);
    const gaps = [...(outcome?.reasons ?? [])];
    if (!owner) gaps.push('missing-owner-write-or-cleanup-entry');
    if (!subscriber) gaps.push('missing-callback-identity');
    if (old) {
      if (outcome?.status !== 'retained' || subscriber?.after !== 'present' ||
          !evidence.top.some(g => g.site === owner?.site && g.holdingSite === subscriber?.site &&
            g.instances.some(i => i.label === label && i.holder === subscriber.seq && i.write === owner.seq))) {
        gaps.push('missing-verified-retainer');
      }
    } else if (outcome?.status !== 'released' || !outcome.targetEnd ||
        !owner?.ends.value || !sources[owner.ends.value.site] ||
        subscriber?.ends.token?.slot !== 'changed' || !sources[subscriber.ends.token.site] ||
        !['owner-collected','member-collected','changed'].includes(subscriber.after)) {
      gaps.push('missing-cleanup-or-release');
    }
    targets.push({ label, write: owner?.seq, callback: subscriber?.seq, gaps });
  }
  return { status: reasons.length || targets.some(t => t.gaps.length) ? 'insufficient-evidence' : 'verified', reasons, targets };
}
