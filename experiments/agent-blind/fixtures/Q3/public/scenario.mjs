import assert from 'node:assert/strict';

function rows(page, selector) {
  return page.locator(selector + ' .tabulator-row');
}

async function checkRows(page, selector, expected) {
  const list = rows(page, selector);
  await list.nth(expected.length - 1).waitFor({state: 'visible'});
  assert.equal(await list.count(), expected.length);
  for (const [index, text] of expected.entries()) {
    const cells = list.nth(index).locator('.tabulator-cell');
    assert.deepEqual((await cells.allTextContents()).map(value => value.trim()), text);
  }
}

const stock = [['东仓', ''], ['A 货架', ''], ['纸箱', '24']];
const preview = [['西仓', ''], ['B 货架', ''], ['标签纸', '50']];

export async function setup(page) {
  await page.locator('#open:enabled').waitFor();
  await checkRows(page, '#stock', stock);
}

export async function action(page, n) {
  await page.locator('#open').click();
  await page.locator('#panel').waitFor({state: 'visible'});
  assert.equal(await page.locator('#title').textContent(), '到货单 ' + (n + 1));
  await checkRows(page, '#preview', preview.slice(0, 1));
  for (const i of [0, 1]) {
    await rows(page, '#preview').nth(i).locator('.tabulator-data-tree-control').click();
    await checkRows(page, '#preview', preview.slice(0, i + 2));
  }
}

export async function back(page) {
  await page.locator('#close').click();
  await page.locator('#panel').waitFor({state: 'hidden'});
  assert.equal(await rows(page, '#preview').count(), 0);
}

export async function assertBaseline(page) {
  assert(await page.locator('#open').isEnabled());
  assert(await page.locator('#panel').isHidden());
  assert.equal(await rows(page, '#preview').count(), 0);
  await checkRows(page, '#stock', stock);
  return {preview: 'closed', stock};
}

export async function peer(page) {
  const toggle = rows(page, '#stock').nth(1).locator('.tabulator-data-tree-control');
  await toggle.click();
  await checkRows(page, '#stock', stock.slice(0, 2));
  await toggle.click();
  await checkRows(page, '#stock', stock);
}
