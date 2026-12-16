// Report projection is a separate layer. Native details are intentionally
// omitted; the identity declarations and promoted records survive projection.
export function projection(counts, report, journal) {
  const stages = ['resources', 'events', 'objects', 'writes', 'links', 'ends', 'checks', 'relations'];
  const output = {}, totals = {};
  for (const [phase, layers] of Object.entries(counts)) {
    const table = output[phase] = {};
    for (const stage of stages) {
      if (!layers[stage]) continue;
      table[stage] = {};
      for (const [op, { received, kept, dropped }] of Object.entries(layers[stage])) {
        if (kept < 0 || received !== kept + dropped) throw Error('counter-mismatch');
        const exported = stage === 'objects' && op.startsWith('declared-') ||
          ['links', 'ends', 'checks', 'relations'].includes(stage) ? kept : 0;
        table[stage][op] = { received: kept, kept: exported, dropped: kept - exported };
        const total = totals[stage] ??= { received: 0, kept: 0, dropped: 0 };
        total.received += kept;
        total.kept += exported;
        total.dropped += kept - exported;
      }
    }
  }
  const links = journal.rows.flatMap(row => row.links.flatMap(link => link.storage ? [link, link.storage] : [link]));
  for (const { phase, kind } of links) {
    const counter = output[phase].writes[kind];
    counter.kept++;
    counter.dropped--;
    totals.writes.kept++;
    totals.writes.dropped--;
    if (counter.dropped < 0) throw Error('unaccounted-write');
  }
  const n = journal.rows.length + links.length;
  const expected = { resources: report.resources, events: report.events, objects: report.objects,
    writes: journal.slots.resources, links: n, checks: n, ends: journal.ends, relations: journal.relations ?? 0 };
  for (const [name, value] of Object.entries(expected)) {
    if ((totals[name]?.received ?? 0) !== value) throw Error('report-mismatch:' + name);
  }
  if (links.length !== journal.protected || totals.objects.kept !== journal.rows.length) throw Error('unaccounted-identity');
  const used = { resources: report.resources + journal.slots.resources,
    events: report.events + journal.slots.events, identitiesUpperBound: report.objects + journal.slots.identitiesUpperBound };
  if (used.resources > 512 || used.events > 2048 || used.identitiesUpperBound > 4096) throw Error('shared-budget-exceeded');
  return { totals, byPhase: output, used };
}

function sameCallback(link, row, sources, rows, facts) {
  const { ids, proof, storage, site, path } = link;
  if (sources[site]?.binding !== 'lexical-this' || ids.parent !== row.identity || !Array.isArray(path) ||
      !path.length || !proof?.watch) return false;
  if (proof.stored !== (storage?.seq ?? null)) return false;
  if (proof.watch.related || proof.final?.related) {
    const a = proof.watch.related, b = proof.final?.related;
    const peer = a && rows.find(r => r.identity === a.identity && r.objectId === a.objectId && r.phase === row.phase);
    const fact = peer && facts.find(f => f.label === peer.label);
    if (!fact || peer === row || !a.field || fact.phase !== peer.phase || fact.alive !== peer.alive ||
        (fact.objectId !== undefined && fact.objectId !== peer.objectId)) return false;
    if (link.after === 'present' && (!peer.alive || a.field !== b?.field || a.identity !== b.identity ||
        a.objectId !== b.objectId)) return false;
  }
  if (storage) {
    if (storage.phase !== link.phase || !Number.isSafeInteger(storage.seq) || storage.seq >= link.seq ||
        !storage.ids?.owner || storage.ids.parent !== ids.owner || storage.ids.value !== ids.value ||
        storage.field !== path[0] || storage.kind !== path[1] || path.length !== 2) return false;
    const expected = storage.kind === 'set' ? 'add' : storage.kind === 'map' ? 'set' : null;
    const write = sources[storage.site];
    if (!expected || write?.op !== expected || write.access !== 'this.' + storage.field + '.' + expected) return false;
  }
  const matches = check => check?.site === site && Array.isArray(check.path) &&
    check.path.length === path.length && path.every((key, index) => key === check.path[index]) &&
    check.container === (storage?.ids.owner ?? ids.owner) &&
    check.member === ids.value && check.receiver === row.identity;
  return matches(proof.watch) && (link.after === 'present' ? row.alive && matches(proof.final) : !proof.final);
}

// The scenario supplies lifecycle facts. Source files, class names, expected
// findings and patch status are not part of the ordering or the decision.
export function assessOwnership(journal, sources, facts) {
  const candidates = new Map();
  const outcomes = [];
  const seen = new Set();
  const endVerified = (end, phase) => end?.phase === phase && !!sources[end.site];
  const unique = name => new Set(journal.rows.map(r => r[name])).size === journal.rows.length;
  const ambiguous = !unique('identity') || !unique('objectId') || !unique('label') ||
    new Set(facts.map(f => f.label)).size !== facts.length;
  for (const fact of facts) {
    const { label, phase, role } = fact;
    const row = journal.rows.find(r => r.label === label);
    const reasons = [];
    if (!row || ambiguous || !row.identity || !row.objectId || row.phase !== phase || row.alive !== fact.alive ||
        (fact.objectId !== undefined && fact.objectId !== row.objectId)) {
      reasons.push('unverified-identity');
    }
    if (role === 'retired' && fact.ended !== true) reasons.push('unverified-end');
    if (journal.errors) reasons.push('observation-error');
    if (reasons.length || role !== 'retired') {
      outcomes.push({ label, status: reasons.length ? 'insufficient-evidence' : 'excluded-' + role, reasons });
      continue;
    }
    const links = row.links.filter(link => {
      if (!Number.isSafeInteger(link.seq) || link.seq > row.enrolledAt || seen.has(link.seq) ||
          link.phase !== phase || link.atWatch !== 'present' ||
          !link.ids?.owner || !link.ids.value || !sources[link.site]) return false;
      seen.add(link.seq);
      if (link.kind === 'subscription') {
        if (!sameCallback(link, row, sources, journal.rows, facts)) return false;
        if (link.storage) {
          if (seen.has(link.storage.seq)) return false;
          seen.add(link.storage.seq);
        }
        return true;
      }
      return link.path.length === 1 || (link.path.length === 0 && link.ids.value === row.identity);
    });
    const containers = links.filter(l => l.kind !== 'subscription');
    const endedOwners = containers.filter(l => l.ids.parent && l.ends.parent?.slot === 'present' &&
      endVerified(l.ends.parent, phase));
    const subscriptions = links.filter(l => l.kind === 'subscription');
    const active = links.filter(l => l.after === 'present');
    const targetEnd = endVerified(row.ends.target, phase);
    const cleanup = subscriptions.some(l => endVerified(l.ends.token, phase) && l.ends.token.slot === 'changed');
    if (!links.length) reasons.push('missing-verified-write');
    if (row.alive && !active.length) reasons.push('missing-post-close-member');
    if (!row.alive && (active.length || links.some(l => l.after === 'unknown'))) reasons.push('inconsistent-release');
    const status = reasons.length ? 'insufficient-evidence' : row.alive ? 'retained' : 'released';
    outcomes.push({ label, status, reasons, active: active.map(l => l.seq),
      ownerEnds: endedOwners.map(l => l.seq), targetEnd, cleanup });
    if (status !== 'retained') continue;
    for (const holder of active) {
      // A still-present membership is direct evidence. A disappearing
      // container only explains ownership when its cleanup entry was seen
      // with that same member and a separate live edge is verified.
      const origins = holder.kind === 'subscription' ? endedOwners : [];
      for (const write of [...origins, holder]) {
        const holdingSite = holder.storage?.site ?? holder.site;
        const key = write.site + '/' + holdingSite;
        if (!candidates.has(key)) candidates.set(key, { site: write.site, holdingSite,
          ownerEnd: write.ends.parent?.site, instances: [] });
        const group = candidates.get(key);
        if (!group.instances.some(i => i.label === label)) group.instances.push({
          label, identity: row.identity, write: write.seq, holder: holder.seq,
          owner: holder.storage?.ids.owner ?? holder.ids.owner, member: holder.ids.value, path: holder.path,
          ...(holder.storage && { registrationOwner: holder.ids.owner, storageWrite: holder.storage.seq }),
        });
      }
    }
  }
  const top = [...candidates.values()].sort((a, b) => b.instances.length - a.instances.length ||
    Number(!!b.ownerEnd) - Number(!!a.ownerEnd) || a.site.localeCompare(b.site)).slice(0, 3);
  return { outcomes, top };
}
