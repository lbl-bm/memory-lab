import assert from 'node:assert/strict';

const header = (page, label) => page.locator('.ag-header-group-cell').filter({hasText: label});
const toggle = (page, label) => header(page, label).locator('.ag-header-expand-icon:visible').click();
const first = (page, id) => page.locator('.ag-row[row-index="0"] .ag-cell[col-id="' + id + '"]');
const cell = async (page, id, value) => {
  await first(page, id).waitFor();
  assert.equal(await first(page, id).textContent(), value);
};

export async function setup(page) {
  await page.locator('output').getByText('160 条记录').or(page.locator('output', {hasText:'160 条记录'})).first().waitFor();
  await cell(page, 'sku', 'A-1001');
}

export async function assertBaseline(page) {
  assert(await page.locator('#summary').isDisabled());
  assert(await page.locator('#orders').isEnabled());
  assert.equal(await page.locator('input[type=search]').inputValue(), '');
  assert.equal(await page.locator('output').textContent(), '160 条记录');
  assert.equal(await header(page, '到货安排').count(), 0);
  assert.equal(await first(page, 'name').count(), 0);
  assert(await header(page, '物料').isVisible());
  await cell(page, 'sku', 'A-1001');
  await cell(page, 'stock', '82');
  return {records: 160, view: '库存概览', first: 'A-1001', stock: 82};
}

export async function action(page) {
  await page.locator('#orders').click();
  assert(await page.locator('#orders').isDisabled());
  await cell(page, 'total', '93');
  assert.equal(await first(page, 'inbound').count(), 0);
  await toggle(page, '到货安排');
  await cell(page, 'inbound', '11');
  await page.locator('.ag-header-cell[col-id="inbound"] .ag-header-cell-label').click();
  await cell(page, 'sku', 'A-1004');
  await cell(page, 'inbound', '9');
  const search = page.locator('input[type=search]');
  await search.fill('玻璃杯');
  await cell(page, 'sku', 'A-1002');
  await cell(page, 'total', '81');
  assert.equal(await page.locator('output').textContent(), '20 条记录');
  await search.fill('');
  await cell(page, 'sku', 'A-1004');
}

export async function back(page) {
  await page.locator('#summary').click();
  await header(page, '到货安排').waitFor({state:'detached'});
  await cell(page, 'sku', 'A-1001');
}

export async function peer(page) {
  await toggle(page, '物料');
  await cell(page, 'name', '密封袋');
  await toggle(page, '物料');
  await first(page, 'name').waitFor({state:'detached'});
}
