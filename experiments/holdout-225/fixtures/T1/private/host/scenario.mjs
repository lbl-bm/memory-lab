import assert from 'node:assert/strict';

const rows = page=>page.locator('#receipts tbody tr');
const search = page=>page.locator('input[type=search]');
const first = page=>rows(page).first().locator('td').allTextContents();
const total = async (page,n)=>assert.equal(await page.locator('#receipts_info').innerText(),'共 '+n+' 单');

export async function setup(page) {
  await page.locator('#receipts_info').waitFor();
  await total(page,8);
}

export async function assertBaseline(page) {
  assert(await page.locator('#preview').isEnabled());
  assert(await page.locator('#cancel').isDisabled());
  assert.equal(await page.locator('output').textContent(),'已入库');
  assert.equal(await search(page).inputValue(),'');
  await total(page,8);
  const entries=await rows(page).allTextContents();
  assert.equal(entries.length,8);
  assert.deepEqual(await first(page),['A101','南区','量杯','16','待复核']);
  return {entries};
}

export async function action(page,n) {
  await page.locator('#preview').click();
  assert(await page.locator('#preview').isDisabled());
  assert.equal(await page.locator('output').textContent(),'第 '+(n+1)+' 批预览');
  await total(page,12);
  await page.locator('#receipts_next').click();
  assert.equal(await rows(page).count(),4);
  assert.deepEqual(await first(page),['B'+(n+1)+'01','西区','量杯','8','预览']);
  await page.locator('th',{hasText:'件数'}).click();
  const cell=rows(page).first().locator('td').nth(2);
  await cell.filter({hasText:'咖啡杯'}).waitFor();
  await search(page).fill('西区');
  await total(page,4);
  assert.deepEqual(await rows(page).locator('td:nth-child(4)').allTextContents(),['5','8','11','13']);
  await search(page).fill('');
  await total(page,12);
  assert.equal(await rows(page).count(),8);
  assert.deepEqual(await first(page),['B'+(n+1)+'03','西区','咖啡杯','5','预览']);
}

export async function back(page) {
  await page.locator('#cancel').click();
  await total(page,8);
}

export async function peer(page) {
  for (const status of ['已复核','待复核']) {
    await page.locator('#check').click();
    assert.deepEqual(await first(page),['A101','南区','量杯','16',status]);
  }
}
