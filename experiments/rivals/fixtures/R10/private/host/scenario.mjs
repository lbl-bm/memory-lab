import assert from 'node:assert/strict';

async function inspect(page,id){
  const panel=page.locator('#'+id);
  const status=panel.locator('output');
  const wait=pattern=>status.filter({hasText:pattern}).waitFor({timeout:3000});
  await wait(/^全图$/);
  const overview=panel.locator('.navigator');
  await overview.waitFor({state:'visible'});
  await panel.locator('[title="Zoom in"]').click();
  await wait(/^中区 · [12]\d\d%$/);
  const box=await overview.boundingBox();
  await overview.click({position:{x:box.width*0.69,y:box.height*0.5}});
  await wait(/^东区 · [12]\d\d%$/);
  await page.waitForFunction(id=>{
    const canvas=document.querySelector('#'+id+' .drawing canvas');
    if(!canvas||!canvas.width||!canvas.height)return false;
    const pixels=canvas.getContext('2d').getImageData(
      Math.floor(canvas.width/2)-50,Math.floor(canvas.height/2)-20,100,40
    ).data;
    let orange=0,blue=0;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]>225&&pixels[i+1]>145&&pixels[i+2]<130)orange++;
      if(pixels[i]>175&&pixels[i+1]>205&&pixels[i+2]>pixels[i]+25)blue++;
    }
    return id==='revision'?orange>1500:blue>1500&&!orange;
  },id,{timeout:2000});
}
export async function peer(page){
  await inspect(page,'original');
  await page.locator('#original [title="Go home"]').click();
  await page.locator('#original output').filter({hasText:/^全图$/}).waitFor({timeout:3000});
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.ok(await page.isEnabled('#close'));
  assert.equal(await page.textContent('#revision strong'),'修订稿 '+(n+1));
  await inspect(page,'revision');
  assert.equal(await page.textContent('#original output'),'全图');
}
export async function back(page){
  await page.click('#close');
  assert.equal(await page.locator('#revision .drawing > *').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isHidden('#revision'));
  assert.ok(await page.isVisible('#original .navigator'));
  assert.ok(await page.isVisible('#original [title="Zoom in"]'));
  const status=await page.textContent('#original output');
  assert.equal(status,'全图');
  return {status,canvases:await page.locator('.drawing canvas').count()};
}
