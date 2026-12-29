import assert from 'node:assert/strict';

async function edit(page, slot, sku, units) {
  const input = page.locator('#' + slot + ' [data-sku="' + sku + '"] input');
  await input.fill(String(units));
  await input.press('Enter');
  await input.blur();
}

function payable(units, currency) {
  const subtotal = units[0] * 1250 + units[1] * 700 + units[2] * 425;
  const discount = subtotal >= 10000 ? 10 : 0;
  const net = Math.round(subtotal * (100 - discount) / 100);
  const due = currency === 'CNY' ? net : Math.round(net * 0.14);
  return {discount, text: currency + ' ' + (due / 100).toFixed(2)};
}

const base = [2, 4, 4];
const quote = id => [4 + id, 4, 4];

async function verifyGrid(page, slot, units, undo, currency = 'CNY') {
  const selector = '#' + slot;
  const {discount, text} = payable(units, currency);
  await page.locator(selector + ' output').filter({hasText: '应付 ' + text + ' · 优惠 ' + discount + '%'}).waitFor();
  const lines = await page.locator(selector + ' tbody tr').evaluateAll(rows => rows.map(tr => [
    tr.cells[0].textContent, tr.cells[1].textContent, tr.querySelector('input').valueAsNumber, tr.cells[3].textContent
  ]));
  assert.deepEqual(lines, ['C12', 'S70', 'T04'].map((sku, i) => {
    const price = [12.5, 7, 4.25][i];
    return [sku, price.toFixed(2), units[i], (price * units[i]).toFixed(2)];
  }));
  assert.equal(await page.isEnabled(selector + ' .undo'), undo);
  return lines;
}

async function archive(page, count, currency = 'CNY') {
  const lines = await page.locator('#archive tr').evaluateAll(rows =>
    rows.map(row => [...row.cells].map(cell => cell.textContent)));
  assert.deepEqual(lines, Array.from({length: count}, (_, index) => {
    const id = count - index;
    const units = quote(id);
    return ['报价 ' + id, units.join(' / '), id === 1 ? '首次' : '变更 1 项', payable(units, currency).text, '套用数量'];
  }));
}

export async function setup(page) {
  await page.waitForSelector('#main article');
  await archive(page, 0);
}

export async function action(page, n) {
  const id = n + 1;
  await page.click('#create');
  assert.ok(await page.isDisabled('#create'));
  assert.ok(await page.isEnabled('#publish'));
  assert.equal(await page.textContent('#draft h3'), '报价 ' + id);
  await verifyGrid(page, 'draft', base, false);
  const units = quote(id);
  await edit(page, 'draft', 'C12', units[0]);
  await verifyGrid(page, 'draft', units, true);
  await edit(page, 'draft', 'S70', 7);
  await verifyGrid(page, 'draft', [units[0], 7, 4], true);
  await page.click('#draft .undo');
  await verifyGrid(page, 'draft', units, true);
  await verifyGrid(page, 'main', base, false);
  await archive(page, n);
}

export async function back(page, n) {
  await page.click('#publish');
  await page.waitForSelector('#create:enabled');
  assert.equal(await page.locator('#draft article').count(), 0);
  await archive(page, n + 1);
}

export async function assertBaseline(page) {
  assert.ok(await page.isEnabled('#create'));
  assert.ok(await page.isDisabled('#publish'));
  assert.ok(await page.isHidden('#draft'));
  assert.equal(await page.inputValue('#currency'), 'CNY');
  return {rows: await verifyGrid(page, 'main', base, false)};
}

export async function peer(page) {
  const count = await page.locator('#archive tr').count();
  assert.ok(count > 0);
  await page.selectOption('#currency', 'USD');
  await verifyGrid(page, 'main', base, false, 'USD');
  await archive(page, count, 'USD');
  await page.selectOption('#currency', 'CNY');
  await archive(page, count);
  for (const id of new Set([count, 1])) {
    await page.click('#archive button[data-revision="' + id + '"]');
    await verifyGrid(page, 'main', quote(id), true);
    await page.click('#main .undo');
    await verifyGrid(page, 'main', base, false);
  }
  await edit(page, 'main', 'T04', 6);
  await verifyGrid(page, 'main', [2, 4, 6], true);
  await page.click('#main .undo');
  await verifyGrid(page, 'main', base, false);
  await archive(page, count);
}
