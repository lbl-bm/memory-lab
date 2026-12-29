import assert from 'node:assert/strict';

const hit=(page,x,y)=>page.locator('canvas').click({position:{x,y}});
async function inventory(page,count){
  assert.equal(await page.textContent('#stock'),'待出库 '+count+' 箱');
}
export async function setup(page){
  await page.locator('canvas').waitFor();
  await inventory(page,5);
  assert.ok(await page.isEnabled('#open'));
}
export async function action(page,n){
  const code='A'+(101+n);
  await inventory(page,5-n);
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.equal(await page.textContent('#check'),'待核对 '+code);
  await hit(page,120+120*n,300);
  assert.equal(await page.textContent('#detail'),'货箱 '+code);
  assert.ok(await page.isDisabled('#send'));
  await hit(page,540,138);
  assert.equal(await page.textContent('#check'),'已核对 '+code);
  assert.ok(await page.isEnabled('#send'));
}
export async function back(page,n){
  await page.click('#send');
  await inventory(page,4-n);
  assert.equal(await page.isEnabled('#open'),n<4);
  await hit(page,120+120*n,300);
  assert.equal(await page.textContent('#detail'),'');
  await hit(page,540,138);
  assert.ok(await page.isDisabled('#send'));
}
export async function assertBaseline(page){
  assert.ok(await page.isDisabled('#send'));
  assert.equal(await page.textContent('#check'),'等待复核');
  assert.equal(await page.textContent('#side'),'正面');
  assert.equal(await page.textContent('#detail'),'');
  assert.ok(await page.locator('canvas').isVisible());
  return {canvases:await page.locator('canvas').count(),side:await page.textContent('#side')};
}
export async function peer(page){
  await hit(page,180,138);
  assert.equal(await page.textContent('#side'),'侧面');
  await hit(page,180,138);
  assert.equal(await page.textContent('#side'),'正面');
}
