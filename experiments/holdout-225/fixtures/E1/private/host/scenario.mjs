import assert from 'node:assert/strict';

async function edit(page, field, suffix, undo, redo) {
  const box = page.locator(field);
  const before = await box.textContent();
  await box.click();
  await box.press('Control+End');
  await box.press(suffix);
  assert.equal(await box.textContent(), before + suffix);
  await page.locator(undo).click();
  assert.equal(await box.textContent(), before);
  await page.locator(redo).click();
  assert.equal(await box.textContent(), before + suffix);
}

export async function setup(page) {
  await page.getByText('展览地点', {exact:false}).first().waitFor();
}

export async function assertBaseline(page) {
  assert(await page.locator('#open').isEnabled());
  assert(await page.locator('section').isHidden());
  assert.equal(await page.locator('#draft').textContent(), '');
  const text = await page.locator('#article').textContent();
  assert.equal(text, '展览地点 南馆 周五');
  assert.equal(await page.locator('#article strong').textContent(), '南馆');
  return {text, panel:'closed'};
}

export async function action(page) {
  await page.locator('#open').click();
  assert(await page.locator('#open').isDisabled());
  assert.equal(await page.locator('#draft').textContent(), '读书会 北厅 周六');
  await edit(page, '#draft', '7', '#prev', '#next');
  assert.equal(await page.locator('#draft strong').textContent(), '北厅');
}

export async function back(page) {
  await page.locator('#cancel').click();
  await page.locator('section').waitFor({state:'hidden'});
}

export async function peer(page) {
  await edit(page, '#article', '8', '#undo', '#redo');
  await page.locator('#undo').click();
}
