// A deliberately small custom filter for Meta's public --leak-filter API.
const fs = require('node:fs');
const ledger = JSON.parse(fs.readFileSync(process.env.ML_LEDGER));
const gated = process.env.ML_POLICY === 'deadline';
const projected = new Set(), accepted = new Set();
let initialized = false, calls = 0;
function initialize(heap) {
  initialized = true;
  const point = ledger.checkpoints.at(-1);
  if (gated && ledger.authority !== 'asserted') return;
  for (const r of point.slots ?? []) {
    if (r.node && !r.removed && (!gated || (r.release === 'at-end' && r.end > r.added && r.end <= point.sequence)))
      projected.add(r.node);
  }
  const o = point.observation;
  if (!o) return;
  for (const r of o.registrations ?? o.entries) {
    if (!r.active || r.removed || r.ambiguous || !r.callback) continue;
    const owner = o.scopes.find(s => (s.id ?? s.key) === r.scope);
    if (gated && (!owner || owner.shared || owner.release === 'shared' ||
        !(owner.end > (r.added ?? r.at) && owner.end <= (o.sequence ?? o.seq)))) continue;
    const fn = heap.getNodeById(r.callback);
    const receiver = fn?.getReferenceNode('context', 'internal')?.getReferenceNode('this', 'context');
    if (receiver?.type === 'object') projected.add(receiver.id);
  }
}
process.on('exit', () => fs.writeFileSync(process.env.ML_DECISIONS, JSON.stringify({
  calls, initialized, projected: [...projected], accepted: [...accepted]
}) + '\n', { flag: 'wx' }));
module.exports = function leakFilter(node, heap) {
  if (!initialized) initialize(heap);
  calls++;
  if (!projected.has(node.id)) return false;
  accepted.add(node.id);
  return true;
};
