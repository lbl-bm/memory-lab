// Admission is conditional on the frozen R11 receiver decision and the usual R4 survivor population.
export const entryLimits = Object.freeze({ work: 200000, slots: 2, lookup: 4096 });

export function entryLedger(mode, literalReserve = 0) {
  const work = { mode, limit: entryLimits.work, literalReserve, headersReadBytes: 0, parsedBytes: 0,
    verifiedHeaps: 0, nodeRows: 0, edgeValidationRows: 0, reverseIndexRows: 0, otherIndexRows: 0,
    slotEdges: 0, registrationRows: 0, familyLookups: 0, selectionRowAllowance: 0, charged: 0, rejected: null };
  const limited = mode === 'cold';
  function room(amount) {
    if (limited && work.charged + amount + literalReserve > work.limit) {
      work.rejected = { charged: work.charged, requiredNext: amount, literalReserve };
      throw Error('cold-pair-index-budget');
    }
  }
  function add(field, n) { room(n); work[field] += n; work.charged += n; }
  return { work, room, add };
}

export function bindMembership(comparison, selected) {
  return {...comparison, decisions: comparison.decisions.map(d => {
    const admitted = selected.has(d.usualReceiver);
    if (d.status === 'scoped-path-contrast' && !admitted)
      return {...d, selected: false, status: 'unknown', reason: 'outside-r4-selection'};
    return {...d, selected: admitted};
  })};
}

const members = selection => selection.groups.flatMap(g => g.instances.map(i => i.nodeId));
export function proposeEntry(points, comparison, indexes, options, baseline, proof, select, meter, catalog) {
  const original = members(baseline), old = new Set(original);
  const decisions = proof.decisions.filter(d => d.status === 'scoped-path-contrast');
  const protectedIds = new Set(decisions.filter(d => old.has(d.usualReceiver)).map(d => d.usualReceiver));
  const outside = new Set(decisions.filter(d => !old.has(d.usualReceiver)).map(d => d.usualReceiver));
  const report = { status: 'unchanged', reason: null, added: [], displaced: [], oldCount: old.size,
    newCount: old.size, oldFamilies: baseline.groups.map(g => g.familyKey), newFamilies: baseline.groups.map(g => g.familyKey) };
  const keep = reason => ({selection: baseline, report: {...report, reason}});
  if (!outside.size) return keep('no-qualified-unsampled-receiver');
  const last = points.findLastIndex(p => p.phase === 'back');
  // The frozen family order precedes the deterministic local ID tie-break used by R4.
  let desired, receiver;
  const candidates = [...outside].sort((a,b) => a-b);
  const startWork = meter.work.familyLookups;
  function lookup() {
    if (meter.work.familyLookups - startWork >= entryLimits.lookup) throw Error('entry-family-lookup-budget');
    meter.add('familyLookups',1);
  }
  try {
    for (const family of comparison.candidates) {
      const ids = indexes[last].byGroup.get(family.familyKey);
      for (const id of candidates) {
        lookup();
        if (ids?.has(id) && !indexes[0].allIds.has(id) &&
            (family.classification === 'continuous-growth' || indexes.slice(1,last+1).filter(i=>i.byGroup.get(family.familyKey)?.has(id)).length>=2)) {
          desired = family; receiver = id; break;
        }
      }
      if (desired) break;
    }
    if (!desired) return keep('outside-r4-survivor-population');
    // Reuse per-family eligible cohorts already built by R4. Only one new family may need a cohort census.
    const n = catalog.has(desired.familyKey) ? 0 : (indexes[last].byGroup.get(desired.familyKey)?.size??0);
    const allowance = n*(points.length+Math.ceil(Math.log2(n+1))+6) + options.maxInstances*(points.length+3) + comparison.candidates.length;
    if (allowance>entryLimits.lookup) return keep('entry-family-materialization-budget');
    meter.add('selectionRowAllowance',allowance);
    const slots = new Map(baseline.groups.map(g => [g.familyKey,g.instances.map(v => v.nodeId)]));
    if (slots.has(desired.familyKey)) {
      const ids = slots.get(desired.familyKey), pos = ids.findLastIndex(id => !protectedIds.has(id));
      if (pos < 0) return keep('family-has-no-replaceable-seat');
      ids[pos] = receiver;
    } else {
      const donor = [...baseline.groups].reverse().find(g => g.instances.length > 0 && g.instances.length <= entryLimits.slots &&
        g.instances.every(i => !protectedIds.has(i.nodeId)));
      if (!donor) return keep('no-bounded-family-exchange');
      slots.delete(donor.familyKey); slots.set(desired.familyKey,[receiver]);
      let remaining = donor.instances.length-1;
      for (const group of comparison.candidates) {
        if (!remaining) break;
        const ids = slots.get(group.familyKey);
        if (!ids || ids.length >= options.maxInstancesPerGroup) continue;
        const order = catalog.get(group.familyKey)?.sampleOrder ?? [];
        for (const id of order) {
          lookup();
          if (!ids.includes(id)) { ids.push(id); remaining--; }
          if (!remaining || ids.length === options.maxInstancesPerGroup) break;
        }
      }
      if (remaining) return keep('equal-sized-replacement-unavailable');
    }
    const selected = select(points,comparison,indexes,options,slots), next = new Set(members(selected));
    if (next.size !== old.size || selected.groups.length !== baseline.groups.length || !next.has(receiver))
      throw Error('inconsistent-entry-membership');
    const displaced = original.filter(id => !next.has(id)), added = [...next].filter(id => !old.has(id));
    if (displaced.length > entryLimits.slots || added.length !== displaced.length || [...protectedIds].some(id=>!next.has(id)))
      throw Error('invalid-entry-exchange');
    return {selection:selected,report:{...report,status:'exchanged',reason:'verified-scoped-receiver',
      receiver,added,displaced,newCount:next.size,newFamilies:selected.groups.map(g=>g.familyKey)}};
  } catch (error) {
    if (['cold-pair-index-budget','entry-family-lookup-budget','local-graph-budget'].includes(error.message)) return keep(error.message);
    throw error;
  }
}
