import assert from 'node:assert/strict';

async function measure(page,y){
  return page.locator('#canvas canvas').evaluate((canvas,y)=>{
    const ctx=canvas.getContext('2d');
    const row=ctx.getImageData(0,y+2,canvas.width,1).data;
    const width=row.filter((v,i)=>i%4===3&&v>0).length;
    const area=ctx.getImageData(0,y,canvas.width,56).data;
    const ink=area.some((v,i)=>i%4===0&&v<90&&area[i+3]>180);
    return {width,ink};
  },y);
}
async function resize(page,button,y){
  const initial=await measure(page,y);
  assert(initial.ink&&initial.width>40);
  await page.click(button);
  const large=await measure(page,y);
  assert(large.ink&&large.width>initial.width+20);
  await page.click(button);
  assert.deepEqual(await measure(page,y),initial);
}
export async function setup(page){await page.locator('#canvas canvas').waitFor();}
export async function action(page){
  await page.click('#preview');
  assert(await page.locator('#close').isEnabled());
  await resize(page,'#body',96);
}
export async function back(page){
  await page.click('#close');
  assert.deepEqual(await measure(page,96),{width:0,ink:true});
}
export async function assertBaseline(page){
  assert(await page.locator('#preview').isEnabled());
  assert(await page.locator('#close').isDisabled());
  assert.deepEqual(await measure(page,96),{width:0,ink:true});
  const title=await measure(page,24);
  assert(title.ink&&title.width>40);
  return title;
}
export async function peer(page){await resize(page,'#title',24);}
