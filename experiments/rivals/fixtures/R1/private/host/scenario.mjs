import assert from 'node:assert/strict';

const receipt=(shift,i)=>shift+'-'+(101+i)+' 共 '+(500+10*shift+i)+' 件';
async function pick(page,id,position,value){
  const panel=page.locator('#'+id);
  await panel.locator('canvas').click({position});
  assert.equal(await panel.locator('output').textContent(),value);
}
export async function peer(page){
  await pick(page,'current',{x:88,y:100},receipt(0,1));
  await pick(page,'current',{x:88,y:60},receipt(0,0));
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  const shift=n+1;
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.ok(await page.isEnabled('#close'));
  assert.equal(await page.textContent('#detail strong'),'班次 '+shift);
  assert.equal(await page.textContent('#detail output'),'请选择工单');
  await pick(page,'detail',{x:88,y:60},receipt(shift,0));
  await page.mouse.wheel(0,120);
  await page.locator('#detail > span').filter({hasText:'从第 4 行开始'}).waitFor({timeout:2000});
  // VTable resumes cell selection 100 ms after the last wheel event.
  await page.waitForTimeout(120);
  await pick(page,'detail',{x:440,y:60},receipt(shift,3));
  assert.equal(await page.textContent('#current output'),receipt(0,0));
}
export async function back(page){
  await page.click('#close');
  assert.equal(await page.locator('#detail canvas').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isHidden('#detail'));
  assert.ok(await page.isVisible('#current canvas'));
  const text=await page.textContent('#current output');
  assert.equal(text,receipt(0,0));
  return {text};
}
