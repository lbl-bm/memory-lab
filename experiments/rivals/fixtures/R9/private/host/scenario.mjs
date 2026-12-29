import assert from 'node:assert/strict';

const row=(page,text)=>page.locator('#formula .hover-row').filter({hasText:text});
const summary='计费规则 · 按重量计费';
const detail='计费规则 · 每千克 8 元，本单运费 20 元。';
const units='计量单位 · 切换单位';
async function check(page,text){
  await row(page,text).waitFor({timeout:2500});
  assert.equal(await page.locator('#formula .hover-row').count(),2);
  assert.ok(await row(page,units).isVisible());
  assert.equal(await page.textContent('output'),'2.5 kg');
  assert.equal((await page.textContent('#formula .view-line')).replaceAll('\u00a0',' '),'weight * rate');
}
export async function setup(page){
  await page.locator('#formula .view-line').click({position:{x:16,y:12}});
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Control+i');
  await check(page,summary);
  await peer(page);
}
export async function action(page){
  await row(page,summary).locator('.codicon-hover-increase-verbosity.enabled').click();
  await check(page,detail);
}
export async function back(page){
  await row(page,detail).locator('.codicon-hover-decrease-verbosity.enabled').click();
  await check(page,summary);
}
export async function peer(page){
  for(const text of ['2500 g','2.5 kg']){
    await row(page,units).locator('a').click();
    await page.locator('output').filter({hasText:text}).waitFor({timeout:1800});
  }
  await check(page,summary);
}
export async function assertBaseline(page){
  await check(page,summary);
  return {summary,units,weight:await page.textContent('output')};
}
