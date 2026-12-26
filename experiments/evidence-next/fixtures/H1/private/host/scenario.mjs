import assert from 'node:assert/strict';
async function toggle(page,id){
  const button=page.locator(id+' button');
  for(const expected of ['全屏输出','普通输出']){
    await button.click();
    await page.locator(id+' > span').filter({hasText:expected}).waitFor();
    assert.equal(await page.locator(id+' > span').textContent(),expected);
  }
}
export async function setup(page){await page.locator('#main[data-ready]').waitFor();}
export async function action(page,n){
  await page.click('#open');
  await page.locator('#preview[data-ready]').waitFor();
  assert.equal(await page.locator('#preview h3').textContent(),'Draft '+(n+1));
  await toggle(page,'#preview');
}
export async function back(page,n){
  await page.click('#close');
  await page.click('#archive');
  assert.equal(await page.locator('output').textContent(),'Draft '+(n+1));
}
export async function assertBaseline(page){
  assert.equal(await page.locator('#preview').count(),0);
  const title=await page.locator('#main h3').textContent();
  assert.equal(title,'Master');
  assert.equal(await page.locator('#main > span').textContent(),'普通输出');
  return {title};
}
export async function peer(page){await toggle(page,'#main');}
