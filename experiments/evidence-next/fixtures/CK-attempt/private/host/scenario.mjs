import assert from 'node:assert/strict';
const texts=page=>page.locator('article p').allTextContents();
export async function setup(page){await page.locator('article p').first().waitFor();}
export async function assertBaseline(page){
  const content=await texts(page);
  assert.deepEqual(content,['地点：礼堂']);
  return content;
}
export async function action(page){
  await page.click('#show');
  assert.deepEqual(await texts(page),['地点：礼堂','日程：周五']);
  await page.click('#edit');
  assert.deepEqual(await texts(page),['地点：礼堂','日程：周五待定']);
}
export async function back(page){await page.click('#hide');}
export async function peer(page){
  await page.click('#change');
  assert.deepEqual(await texts(page),['地点：北馆']);
  await page.click('#change');
  assert.deepEqual(await texts(page),['地点：礼堂']);
}
