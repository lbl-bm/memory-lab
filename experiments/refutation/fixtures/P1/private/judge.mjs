import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline, peer} from '../public/scenario.mjs';

export async function setup(page) {
  await ui.setup(page);
  await page.evaluate(() => {
    const main = globalThis.lab.services().get('views').get('main');
    globalThis.__orderCheck = {
      peer: new WeakRef(main), root: new WeakRef(main.root), seen: new WeakSet([main]),
      nodes: new WeakSet([main.root]), serial: 0
    };
  });
}

export function subject(role) {
  const services = globalThis.lab.services();
  const views = services.get('views');
  const check = globalThis.__orderCheck;
  const opened = role === 'opened';
  const main = views.get('main');
  if (views.size !== (opened ? 2 : 1) || views.has('draft') !== opened ||
      main !== check.peer.deref() || main.root !== check.root.deref() ||
      services.get('publishing').size) throw Error('unexpected workbook state');
  function examine(grid, slot, revision, units) {
    if (grid.book !== 'west' || grid.revision !== revision || grid.rows.size !== 3 ||
        grid.rows.get('C12').units !== units || grid.rows.get('S70').units !== 4 ||
        grid.rows.get('T04').units !== 4 || !grid.root.isConnected ||
        grid.root !== document.querySelector('#' + slot + ' article') ||
        grid.root.querySelectorAll('tbody tr').length !== 3) throw Error('wrong grid');
  }
  examine(main, 'main', 0, 2);
  if (!opened) return main;
  const draft = views.get('draft');
  examine(draft, 'draft', check.serial, 4 + check.serial);
  if (main.constructor !== draft.constructor || main.rows === draft.rows ||
      main.rows.get('C12') === draft.rows.get('C12')) throw Error('shared worksheet');
  return draft;
}

export async function action(page, n) {
  await ui.action(page, n);
  await page.evaluate(id => { globalThis.__orderCheck.serial = id; }, n + 1);
  const handle = await page.evaluateHandle(subject, 'opened');
  try {
    await page.evaluate(grid => {
      const check = globalThis.__orderCheck;
      if (check.seen.has(grid) || check.nodes.has(grid.root)) throw Error('reused draft');
      check.seen.add(grid);
      check.nodes.add(grid.root);
      check.draft = new WeakRef(grid);
      check.article = new WeakRef(grid.root);
    }, handle);
  } finally { await handle.dispose(); }
}

export async function back(page, n) {
  await ui.back(page, n);
  const peer = await page.evaluateHandle(subject, 'peer');
  await peer.dispose();
  assert.ok(await page.evaluate(count => {
    const services = globalThis.lab.services();
    const check = globalThis.__orderCheck;
    const grid = check.draft.deref();
    const article = check.article.deref();
    const records = services.get('comparison').quotes;
    if (grid?.root?.isConnected || article?.isConnected || records.size !== count) return false;
    for (let id = 1; id <= count; id++) {
      const quote = records.get(id);
      if (quote.book !== 'west' || quote.revision !== id ||
          quote.rows[0].units !== 4 + id || quote.rows[1].units !== 4 ||
          quote.rows[2].units !== 4 || quote.rate !== 10) return false;
    }
    return true;
  }, n + 1));
}
