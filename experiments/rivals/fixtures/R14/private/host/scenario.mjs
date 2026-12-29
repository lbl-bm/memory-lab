import assert from 'node:assert/strict';
const step=(page,id,name)=>page.locator('#'+id+' .chart .x6-node[data-cell-id="'+name+'"]').first();
async function select(page,id,name,expected){
  await step(page,id,name).click({timeout:1900});
  assert.equal(await page.textContent('#'+id+' output'),expected);
}
async function verify(page,id,hours){
  const main=page.locator('#'+id+' .chart');
  assert.equal(await main.locator('.x6-node').count(),3);
  assert.equal(await main.locator('.x6-edge').count(),2);
  assert.equal(await main.locator('.step').textContent({timeout:1800}),'复核 · '+hours+' 小时');
}
export async function peer(page){
  await verify(page,'live',2);
  await select(page,'live','ship','出库');
  await select(page,'live','check','复核');
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  assert.equal(await page.textContent('#summary'),'复核限时 '+(1+n)+' 小时');
  await page.click('#open');
  await verify(page,'draft',1+n);
  await select(page,'draft','pick','拣货');
  assert.ok(await page.isDisabled('#extend'));
  await select(page,'live','ship','出库');
  const panel=await page.locator('#draft .chart').boundingBox();
  const ship=step(page,'draft','ship');
  const old=await ship.boundingBox();
  const delta=n%2?-60:60;
  assert.ok(Math.abs(old.y-panel.y-(n%2?120:60))<4);
  const x=old.x+old.width/2,y=old.y+old.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y+delta,{steps:6});
  await page.mouse.up();
  assert.ok(Math.abs((await ship.boundingBox()).y-old.y-delta)<2);
  await select(page,'draft','check','复核');
  await page.click('#extend');
  await verify(page,'draft',2+n);
  await verify(page,'live',2);
  await select(page,'live','check','复核');
}
export async function back(page,n){
  await page.click('#close');
  assert.equal(await page.textContent('#summary'),'复核限时 '+(2+n)+' 小时');
}
export async function assertBaseline(page){
  assert(await page.isEnabled('#open'));
  assert(await page.isDisabled('#extend'));
  assert(await page.isDisabled('#close'));
  assert(await page.isHidden('#draft'));
  assert.equal(await page.locator('#draft .chart > *').count(),0);
  await verify(page,'live',2);
  const status=await page.textContent('#live output');
  assert.equal(status,'复核');
  return {status};
}
