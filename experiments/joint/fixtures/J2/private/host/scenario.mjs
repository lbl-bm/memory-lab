import assert from 'node:assert/strict';

const status=page=>page.locator('output').textContent();
const bend=(page,y)=>page.locator('#map').click({position:{x:340,y}});
async function drawing(page){
  return page.locator('#map').evaluate(canvas=>{
    const ctx=canvas.getContext('2d');
    function ink(y){
      const data=ctx.getImageData(190,y-5,10,10).data;
      let green=0,orange=0;
      for(let i=0;i<data.length;i+=4){
        if(data[i]===23&&data[i+1]===109&&data[i+2]===85)green++;
        if(data[i]===196&&data[i+1]===85&&data[i+2]===40)orange++;
      }
      return green>20?'green':orange>20?'orange':'blank';
    }
    return [73,107,233,267].map(ink);
  });
}
const original=['green','blank','blank','blank'];
export async function setup(page){await page.locator('#map').waitFor();}
export async function action(page,n){
  await page.click('#compare');
  assert.ok(await page.locator('#compare').isDisabled());
  assert.ok(await page.locator('#close').isEnabled());
  const label='现行线 · 北绕 / 方案 '+(n+1)+' · ';
  assert.equal(await status(page),label+'北绕');
  assert.deepEqual(await drawing(page),['green','blank','orange','blank']);
  await bend(page,210);
  assert.equal(await status(page),label+'南绕');
  assert.deepEqual(await drawing(page),['green','blank','blank','orange']);
}
export async function back(page){
  await page.click('#close');
  assert.deepEqual(await drawing(page),original);
}
export async function assertBaseline(page){
  assert.ok(await page.locator('#compare').isEnabled());
  assert.ok(await page.locator('#close').isDisabled());
  const text=await status(page),pixels=await drawing(page);
  assert.equal(text,'现行线 · 北绕');
  assert.deepEqual(pixels,original);
  return {text,pixels};
}
export async function peer(page){
  await bend(page,50);
  assert.equal(await status(page),'现行线 · 南绕');
  assert.deepEqual(await drawing(page),['blank','green','blank','blank']);
  await bend(page,130);
  assert.equal(await status(page),'现行线 · 北绕');
  assert.deepEqual(await drawing(page),original);
}
