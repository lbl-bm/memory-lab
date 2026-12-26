import assert from 'node:assert/strict';

const click=(page,x,y)=>page.locator('.upper-canvas').click({position:{x,y}});
const label=page=>page.locator('output').textContent();
async function colors(page,y){
  return page.locator('#poster').evaluate((canvas,y)=>{
    const pixels=canvas.getContext('2d').getImageData(85,y,130,26).data;
    let blue=0,red=0;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]===33&&pixels[i+1]===58&&pixels[i+2]===87)blue++;
      if(pixels[i]===182&&pixels[i+1]===60&&pixels[i+2]===37)red++;
    }
    return [blue>50,red>50];
  },y);
}
async function recolor(page,y,text){
  await click(page,123,y);
  assert.equal(await label(page),text+' · 蓝');
  assert.deepEqual(await colors(page,y-12),[true,false]);
  await page.click('#color');
  assert.equal(await label(page),text+' · 红');
  assert.deepEqual(await colors(page,y-12),[false,true]);
}
export async function setup(page){await page.locator('.upper-canvas').waitFor();}
export async function action(page,n){
  await page.click('#add');
  assert.ok(await page.locator('#add').isDisabled());
  await recolor(page,191,'STAGE '+(n+1));
  assert.ok(await page.locator('#remove').isEnabled());
}
export async function back(page){
  await page.click('#remove');
  assert.deepEqual(await colors(page,179),[false,false]);
}
export async function assertBaseline(page){
  assert.ok(await page.locator('#add').isEnabled());
  for(const button of ['#color','#remove'])assert.ok(await page.locator(button).isDisabled());
  assert.equal(await label(page),'未选择');
  assert.deepEqual(await colors(page,71),[true,false]);
  assert.deepEqual(await colors(page,179),[false,false]);
  const stripe=await page.locator('#poster').evaluate(c=>Array.from(c.getContext('2d').getImageData(43,100,1,1).data));
  assert.deepEqual(stripe,[33,58,87,255]);
  return {stripe,selection:await label(page)};
}
export async function peer(page){
  await recolor(page,83,'RIVER FEST');
  assert.ok(await page.locator('#remove').isDisabled());
  await page.click('#color');
  assert.equal(await label(page),'RIVER FEST · 蓝');
  await click(page,590,260);
}
