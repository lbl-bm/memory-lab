import assert from 'node:assert/strict';

const tap=(page,x)=>page.locator('canvas').click({position:{x,y:100}});
async function checkInk(page,x,tone){
  await page.waitForFunction(({x,tone})=>{
    const canvas=document.querySelector('canvas');
    const tile=document.createElement('canvas');
    tile.width=240;
    tile.height=80;
    const pen=tile.getContext('2d');
    pen.drawImage(canvas,x-120,60,240,80,0,0,240,80);
    const rgba=pen.getImageData(0,0,240,80).data;
    let blue=0,green=0;
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i+2]-rgba[i+1]>38)blue++;
      if(rgba[i+1]-rgba[i+2]>38)green++;
    }
    if(tone==='深蓝')return blue>100&&!green;
    if(tone==='松绿')return green>100&&!blue;
    return !blue&&!green;
  },{x,tone},{timeout:3000});
}
export async function setup(page){
  await page.locator('canvas').waitFor();
  await checkInk(page,190,'深蓝');
}
export async function peer(page){
  for(const tone of ['松绿','深蓝']){
    await tap(page,190);
    assert.equal(await page.textContent('#sample'),tone);
    await checkInk(page,190,tone);
  }
}
export async function action(page,n){
  await page.click('#next');
  assert.ok(await page.isDisabled('#next'));
  assert.ok(await page.isEnabled('#discard'));
  assert.equal(await page.textContent('#job'),(n%2?'加急':'常规')+' · B'+(101+n));
  assert.equal(await page.textContent('#tone'),'深蓝');
  await checkInk(page,570,'深蓝');
  await tap(page,570);
  assert.equal(await page.textContent('#tone'),'松绿');
  await checkInk(page,570,'松绿');
  assert.equal(await page.textContent('#sample'),'深蓝');
}
export async function back(page){
  await page.click('#discard');
  await checkInk(page,570,'');
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#next'));
  assert.ok(await page.isDisabled('#discard'));
  assert.equal(await page.textContent('#job'),'待试排');
  assert.equal(await page.textContent('#tone'),'');
  assert.equal(await page.textContent('#sample'),'深蓝');
  assert.ok(await page.isVisible('canvas'));
  return {canvases:await page.locator('canvas').count(),sample:await page.textContent('#sample')};
}
