import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { sha256 } from '../../src/heap-identity.mjs';

const base = fileURLToPath(new URL('../collaboration/', import.meta.url));
const runs = resolve(base, '../../runs');
mkdirSync(runs, { recursive: true });
const dir = mkdtempSync(join(runs, 'triplets-'));
console.log(dir);
const read = path => JSON.parse(readFileSync(path));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const frozen = [];
const historical = process.argv.slice(2);
assert.ok([0, 2].includes(historical.length), 'Optionally supply original document and slot runs');
for (const mode of historical.length ? ['mounted', 'post-close'] : ['mounted']) {
  for (const [i, kind] of ['shared', 'slot'].entries()) for (const arm of ['before', 'fixed']) {
    const id = 'input-' + frozen.length;
    const folder = join(dir, id);
    mkdirSync(folder);
    let source = folder;
    if (mode === 'mounted') {
      const script = i ? 'slot-capture.mjs' : 'capture.mjs';
      const cmd = spawnSync(process.execPath, ['--expose-gc', '--enable-source-maps', join(base, script), arm, folder, '--triplet'],
        { cwd: base, env: { TZ: 'UTC' }, timeout: 90000, stdio: 'inherit' });
      assert.equal(cmd.status, 0, 'Capture failed');
    } else {
      source = resolve(historical[i], arm);
      const series = read(join(source, 'series.json')), ledger = read(join(source, 'owners.json'));
      const keep = values => [values[0], ...values.slice(-2)];
      series.points = keep(series.points);
      ledger.checkpoints = keep(ledger.checkpoints);
      for (const p of series.points) copyFileSync(join(source, p.path), join(folder, p.path));
      write(join(folder, 'series.json'), series);
      write(join(folder, 'owners.json'), ledger);
    }
    const data = read(join(source, 'oracle.json'));
    const ledger = read(join(folder, 'owners.json')), series = read(join(folder, 'series.json'));
    const last = ledger.checkpoints.at(-1);
    const rows = data.followup;
    const selected = i ? rows.filter(row => row.extension) : rows.filter(row => row.managerAlive);
    const positives = selected.map(row => {
      if (i) {
        const slot = last.slots.find(e => e.scope === row.scope && e.node === row.id);
        assert.ok(slot);
        return { receiver: row.id, victim: row.elementId, property: [slot.holder, slot.key, slot.node] };
      }
      const entry = last.observation.registrations.find(r => r.scope === 'view-' + row.cycle && r.event === 'destroy' && r.active);
      assert.ok(entry);
      if (mode === 'mounted') assert.equal(entry.callback, row.handlerId);
      return { receiver: row.managerId, victim: row.editorId, subscription: [entry.set, entry.callback, row.managerId] };
    });
    const shared = i ? [last.slots.find(e => e.scope === 'persistent').node] : rows.map(row => row.historyId);
    const behavior = i ? { peer: data.peerEditable, next: data.replacementEditable,
      afterReplacement: data.replaced.filter(e => e.extension || e.element).length } :
      { delta: rows.map(r => r.closed - r.before), ...data.reuse, ...data.reopen };
    assert.equal(positives.length, arm === 'before' ? i ? 1 : 3 : 0);
    assert.ok(shared.every(Number.isSafeInteger));
    assert.ok(i ? behavior.peer && behavior.next && !behavior.afterReplacement :
      behavior.roundTrip && behavior.liveHistories === 3 && (mode !== 'mounted' || behavior.editorReopenedAndReplicated));
    assert.equal(series.points.length, 3);
    const heaps = series.points.map((p, n) => {
      const bytes = readFileSync(join(folder, p.path)), hash = sha256(bytes);
      assert.equal(hash, ledger.checkpoints[n].sha256);
      return { phase: p.phase, bytes: bytes.length, sha256: hash };
    });
    assert.equal(new Set(heaps.map(h => h.sha256)).size, 3);
    write(join(folder, 'withheld.json'), { ...ledger, authority: 'unknown' });
    frozen.push({ id, mode, kind, arm, heaps, positives, shared, behavior, ledgerSha256: sha256(readFileSync(join(folder, 'owners.json'))) });
  }
}
write(join(dir, 'labels.json'), frozen);
write(join(dir, 'seal.json'), { sha256: sha256(readFileSync(join(dir, 'labels.json'))),
  plan: sha256(readFileSync(new URL('./PLAN.md', import.meta.url))) });
