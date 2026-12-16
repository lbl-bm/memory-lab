import assert from 'node:assert/strict';
import { collectSample } from '../../../src/runner.mjs';

async function palette(page, name) {
  await page.keyboard.press('F1');
  const widget = page.locator('.quick-input-widget');
  await widget.locator('input').first().fill('>' + name);
  await widget.locator('.monaco-list-row').first().getByText(name, { exact: true }).click();
}
async function clickLine(page, index) {
  await page.locator('.view-lines').nth(index).click({ position: { x: 15, y: 10 } });
}
async function keys(page, ...steps) {
  for (const key of steps) await page.keyboard.press(key);
}
async function expectCells(page, ...cells) {
  await page.waitForFunction(expected => JSON.stringify(lab.state().cells) === JSON.stringify(expected), cells);
}
async function notebook(page, row, cycle) {
  await expectCells(page, 'alpha\nbeta', 'peer');
  await clickLine(page, 0);
  await keys(page, 'Control+Home', 'End');
  await palette(page, 'Notebook: Split Cell');
  await expectCells(page, 'alpha\n', 'beta', 'peer');
  const id = await page.evaluate(() => {
    const cell = lab.cells()[1];
    lab.refs.push(lab.watch(cell));
    return cell.handle;
  });
  row.handles.push(id);
  await palette(page, 'Notebook: Join With Next Cell');
  await expectCells(page, 'alpha\n\nbeta', 'peer');
  await keys(page, 'Control+z');
  await expectCells(page, 'alpha\n', 'beta', 'peer');
  await keys(page, 'Control+y');
  await expectCells(page, 'alpha\n\nbeta', 'peer');
  await clickLine(page, 0);
  await keys(page, 'Control+Home', 'End', 'Delete');
  await expectCells(page, 'alpha\nbeta', 'peer');
  await clickLine(page, 1);
  await keys(page, 'Control+End', 'x');
  await expectCells(page, 'alpha\nbeta', 'peerx');
  await keys(page, 'Control+z');
  await expectCells(page, 'alpha\nbeta', 'peer');
  await keys(page, 'Control+y');
  await expectCells(page, 'alpha\nbeta', 'peerx');
  await keys(page, 'Control+z');
  await expectCells(page, 'alpha\nbeta', 'peer');
  await clickLine(page, 0);
  await keys(page, 'Control+Home', 'End');
  assert.ok(await page.evaluate(() => lab.state().focus === 0 && lab.current.deref() === lab.cells()[0] && lab.peer.deref() === lab.cells()[1]));
  row.returns.push(cycle);
}

export async function actions(page, cdp, row, policy) {
  const { cycles, settle } = policy;
  const sample = async cycle => collectSample(cdp, 'back', cycle, settle.afterCompletionMs);
  await cdp.send('HeapProfiler.enable');
  if (row.probe) await page.evaluate(async measure => {
    const { installResourceObserver } = await import('/observer.mjs');
    let budget;
    if (measure) {
      lab.meter = (await import('/meter.mjs')).observationMeter();
      if (globalThis.__mlPrepare) {
        const { ownershipObserver, nativeBudget } = await import('/ownership.mjs');
        globalThis.__mlWrites = lab.writes = ownershipObserver(lab.meter);
        budget = nativeBudget;
      }
    }
    lab.observer = installResourceObserver({ registry: { sites: [] }, epochId: crypto.randomUUID(), meter: lab.meter, ...budget });
  }, !!row.measure);
  await page.evaluate(() => {
    let next = 0;
    lab.watch = obj => {
      const ref = new WeakRef(obj);
      const id = lab.observer?.trackObject(obj, String(++next));
      if (lab.observer && !id) throw Error('Object tracking budget exceeded');
      lab.writes?.watch(obj, id, next);
      return { deref() {
        const value = ref.deref();
        if (id && lab.observer.resolve(id) !== value) throw Error('Probe and independent witness disagree');
        return value;
      } };
    };
  });
  if (row.id === 'VS02') return diff(page, row, policy, sample);
  if (row.id === 'VS03') return timeline(page, row, policy, sample);
  await page.evaluate(() => {
    lab.refs = [];
    lab.current = new WeakRef(lab.cells()[0]);
    lab.peer = new WeakRef(lab.cells()[1]);
  });
  row.handles = [];
  row.returns = [];
  for (let cycle = 0; cycle <= cycles; cycle++) {
    await notebook(page, row, cycle);
    await sample(cycle);
  }
  await page.waitForTimeout(settle.followupMs);
  await sample(cycles);
  const facts = await page.evaluate(() => ({
    current: lab.current.deref() === lab.cells()[0],
    peer: lab.peer.deref() === lab.cells()[1],
    rows: lab.refs.map(ref => {
      const obj = ref.deref();
      return { alive: !!obj, active: !!obj && lab.cells().includes(obj), held: !!obj && lab.inStore(obj) };
    }),
  }));
  assert.equal(new Set(row.handles).size, cycles + 1);
  assert.ok(facts.rows.every(r => !r.active));
  row.facts = facts;
  row.actions = true;
  row.sibling = facts.peer && facts.current;
  row.retained = facts.rows.slice(1, cycles + 1).every(r => r.alive && r.held);
  row.released = facts.rows.slice(1, cycles + 1).every(r => !r.alive);
}

async function diff(page, row, { cycles, settle }, sample) {
  const phase = name => row.measure && row.probe && page.evaluate(n => lab.meter.phase(n), name);
  await page.evaluate(() => {
    lab.entries = [];
    lab.ids = new WeakMap();
  });
  const open = async () => {
    await palette(page, 'Compare Local Samples');
    await page.waitForFunction(() => lab.state().open === 1 && lab.state().texts[0] && lab.gutters()[0].length);
    assert.deepEqual(await page.evaluate(() => lab.state().texts[0]), ['one\ntwo\nthree', 'one\nchanged\nthree']);
  };
  const snapshot = () => page.evaluate(() => lab.entries.filter(x => x.ref.deref()).map(x => x.id));
  row.cycles = [];
  for (let cycle = 0; cycle <= cycles; cycle++) {
    await phase(cycle ? 'return-' + cycle : 'warmup');
    await open();
    await keys(page, 'Control+Backslash');
    await page.waitForFunction(() => lab.state().groups === 2 && lab.state().open === 2 && lab.state().texts.every(Boolean) && lab.gutters().every(a => a.length));
    const ids = await page.evaluate(() => lab.gutters().flat().map(view => {
      const item = view.gutterItemView;
      if (!lab.ids.has(item)) {
        const id = lab.entries.length + 1;
        lab.ids.set(item, id);
        lab.entries.push({ id, ref: lab.watch(item) });
      }
      return lab.ids.get(item);
    }));
    assert.equal(new Set(ids).size, 2);
    assert.deepEqual(await page.evaluate(() => lab.state().texts[1]), ['one\ntwo\nthree', 'one\nchanged\nthree']);
    await keys(page, 'Control+k', 'Control+w');
    await page.waitForFunction(() => lab.state().open === 0 && lab.state().groups === 1);
    await sample(cycle);
    row.cycles.push({ cycle, ids, live: await snapshot() });
  }
  await phase('followup');
  await page.waitForTimeout(settle.followupMs);
  await sample(cycles);
  row.live = await snapshot();
  if (row.measure && row.probe) row.journal = await page.evaluate(() => {
    const journal = lab.writes?.snapshot();
    globalThis.__mlWrites = undefined;
    return journal;
  });
  row.extra = row.live.filter(id => !row.cycles[0].ids.includes(id));
  row.actions = true;
  await phase('reopen');
  await open();
  const [warm, ...measured] = row.cycles;
  row.reopened = await page.evaluate(() => lab.ids.get(lab.gutters()[0][0].gutterItemView));
  row.sibling = row.reopened === warm.ids[0];
  assert.ok(row.sibling, 'Reopened pane differs from the warm control');
  const split = measured.map(c => c.ids[1]);
  assert.ok(measured.every(c => c.ids[0] === warm.ids[0]), 'Unstable cached pane');
  assert.equal(new Set([...warm.ids, ...split]).size, cycles + 2, 'Ambiguous split identity');
  assert.ok(row.live.includes(warm.ids[0]), 'Warmed pane lost');
  row.retained = split.every(id => row.extra.includes(id)) && row.live.length > warm.live.length;
  row.released = !row.extra.length && row.live.length <= warm.live.length;
}

async function timeline(page, row, { cycles, settle }, sample) {
  await keys(page, 'Control+Shift+e');
  const header = page.locator('.pane-header').filter({ hasText: /timeline/i });
  await header.click();
  await page.getByText(/^Revision \d+$/).first().waitFor();
  await page.evaluate(() => { lab.epochs = []; });
  row.cycles = [];
  for (let cycle = 0; cycle <= cycles; cycle++) {
    await page.evaluate(() => {
      const store = lab.timeline().visibilityDisposables;
      lab.epochs.push({ pane: new WeakRef(lab.timeline()), store: new WeakRef(store),
        tokens: [...store._toDispose].map(x => new WeakRef(x)) });
    });
    await keys(page, 'Control+Shift+f');
    await header.waitFor({ state: 'hidden' });
    const disposed = await page.evaluate(() => {
      const e = lab.epochs.at(-1);
      const pane = e.pane.deref();
      if (pane) e.hidden = lab.listeners(pane).map(list => new WeakSet(list));
      return e.store.deref()?.isDisposed ?? null;
    });
    await keys(page, 'Control+Shift+e');
    await header.waitFor();
    await page.waitForFunction(() => lab.timeline()?.uri?.toString() === 'tmp:/left.txt' && lab.timeline().visibilityDisposables._toDispose.size === 2);
    const replaced = await page.evaluate(() => {
      const e = lab.epochs.at(-1);
      if (e.hidden && e.pane.deref() === lab.timeline()) {
        e.added = lab.listeners(lab.timeline()).map((list, i) =>
          list.filter(listener => !e.hidden[i].has(listener)).map(listener => new WeakRef(listener)));
      }
      return e.store.deref() !== lab.timeline().visibilityDisposables;
    });
    const before = await page.evaluate(() => lab.refreshes);
    await header.hover();
    await header.locator('.codicon-timeline-refresh').click();
    await page.waitForFunction(n => lab.refreshes > n && document.body.innerText.includes('Revision ' + lab.refreshes), before);
    row.cycles.push({ cycle, disposed, replaced, refresh: await page.evaluate(() => lab.refreshes) });
    await sample(cycle);
  }
  await page.waitForTimeout(settle.followupMs);
  await sample(cycles);
  row.tokens = await page.evaluate(() => lab.epochs.map(e => e.tokens.map(t => !!t.deref())));
  row.listenersAfterReturn = await page.evaluate(() => lab.epochs.map(e =>
    e.added?.map(list => list.map(t => !!t.deref())) ?? null));
  row.actions = row.cycles.every(c => c.replaced);
  row.sibling = true;
  row.reason = 'No confirmed consecutive visible calls without a hide. Listener deltas can include unrelated subscribers.';
}
