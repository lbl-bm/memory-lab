import assert from 'node:assert/strict';

const status=page=>page.locator('output').textContent();
const normal='演出 · 音乐厅 ／ 彩排 · 音乐厅';
const control=id=>'#'+id+' + .ts-wrapper .ts-control';
async function selected(page,id,value,name){
  assert.equal(await page.locator('#'+id).inputValue(),value);
  const item=page.locator(control(id)+' .item');
  assert.ok(await item.isVisible());
  assert.equal(await item.textContent(),name);
}
export async function setup(page){
  await page.locator(control('show')).waitFor();
}
export async function action(page){
  await page.click('#search');
  assert.ok(await page.locator('#search').isDisabled());
  assert.ok(await page.locator('#cancel').isEnabled());
  await selected(page,'rehearsal','hall','音乐厅');
  const box=control('rehearsal');
  await page.click(box);
  await page.fill(box+' input','星空');
  const options=page.locator('#rehearsal + .ts-wrapper .ts-dropdown .option');
  await page.waitForFunction(()=>document.querySelectorAll('#rehearsal + .ts-wrapper .ts-dropdown .option').length===1);
  assert.equal(await options.textContent(),'星空阁');
  await options.click();
  await selected(page,'rehearsal','loft','星空阁');
  assert.equal(await status(page),'演出 · 音乐厅 ／ 彩排 · 星空阁');
}
export async function back(page){
  await page.click('#cancel');
  assert.equal(await page.locator('#rehearsal + .ts-wrapper').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.locator('#search').isEnabled());
  assert.ok(await page.locator('#cancel').isDisabled());
  assert.equal(await page.locator('.ts-wrapper').count(),1);
  await selected(page,'show','hall','音乐厅');
  assert.equal(await page.locator('#rehearsal').inputValue(),'hall');
  assert.equal(await page.locator('#rehearsal option').count(),4);
  const text=await status(page);
  assert.equal(text,normal);
  return {text};
}
export async function peer(page){
  for(const [value,name] of [['stage','小剧场'],['hall','音乐厅']]){
    await page.click(control('show'));
    await page.click('#show + .ts-wrapper .ts-dropdown .option[data-value="'+value+'"]');
    await selected(page,'show',value,name);
    assert.equal(await status(page),'演出 · '+name+' ／ 彩排 · 音乐厅');
  }
}
