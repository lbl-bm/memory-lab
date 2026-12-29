import assert from 'node:assert/strict';

async function measure(page,x,name,mm){
  await page.locator('canvas').click({position:{x,y:150}});
  assert.equal(await page.textContent('#point'),name+' '+mm+' mm');
}
export async function peer(page){
  await measure(page,250,'参考样',0);
  await measure(page,150,'参考样',8);
}
export async function setup(page){
  await page.locator('#open:enabled').waitFor();
  await peer(page);
}
export async function action(page,n){
  const mm=9+n;
  await page.click('#open');
  assert.equal(await page.textContent('#job'),'打样单 '+(701+n));
  assert.equal(await page.textContent('#point'),'请测量');
  assert.ok(await page.isDisabled('#open'));
  await measure(page,450,'设计稿',mm);
  await measure(page,750,'扫描样',mm+1);
  assert.equal(await page.textContent('#delta'),'高度差 1 mm');
  assert.ok(await page.isDisabled('#finish'));
  await page.click('#raise');
  assert.equal(await page.textContent('#point'),'请测量');
  assert.ok(await page.isDisabled('#raise'));
  await page.click('#grid');
  assert.equal(await page.textContent('#grid'),'隐藏网格');
  await measure(page,450,'设计稿',mm+1);
  await measure(page,750,'扫描样',mm+1);
  assert.equal(await page.textContent('#delta'),'高度差 0 mm');
  assert.ok(await page.isEnabled('#finish'));
  await page.click('#grid');
  assert.equal(await page.textContent('#grid'),'显示网格');
}
export async function back(page){
  await page.click('#finish');
  await page.locator('canvas').click({position:{x:450,y:150}});
  await page.locator('canvas').click({position:{x:750,y:150}});
  assert.equal(await page.textContent('#point'),'请测量');
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#raise'));
  assert.ok(await page.isDisabled('#finish'));
  assert.equal(await page.textContent('#delta'),'');
  assert.equal(await page.textContent('#grid'),'显示网格');
  assert.equal(await page.textContent('#job'),'待复核');
  assert.ok(await page.isVisible('canvas'));
  return {views:await page.locator('canvas').count(),job:await page.textContent('#job')};
}
