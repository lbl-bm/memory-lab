import assert from 'node:assert/strict';

async function text(page,id,expected){
  await page.waitForFunction(([id,expected])=>{
    const lines=[...document.querySelectorAll('#'+id+' .view-lines .view-line')];
    return lines.length===2&&lines.map(node=>node.textContent.replaceAll('\u00a0',' ')).join('|')===expected;
  },[id,expected],{timeout:1800});
}
async function edit(page,id){
  await page.locator('#'+id+' .view-line').last().click({position:{x:12,y:10}});
  await page.keyboard.press('End');
  await page.keyboard.press('x');
}
async function highlight(page,id){
  await page.locator('#'+id+' .view-line').first().click({position:{x:12,y:10}});
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(id=>{
    const marks=[...document.querySelectorAll('#'+id+' .wordHighlightText')];
    return marks.length===2&&marks.every(m=>m.getBoundingClientRect().width>30&&m.getBoundingClientRect().height>0);
  },id,{timeout:2400});
}
const normal='order placed|order shipped';
export async function setup(page){
  await text(page,'template',normal);
  await highlight(page,'template');
}
export async function action(page,n){
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.ok(await page.isEnabled('#close'));
  assert.equal(await page.textContent('section h3'),'草稿 '+(n+1));
  await text(page,'draft','parcel ready|parcel sent');
  await edit(page,'draft');
  await text(page,'draft','parcel ready|parcel sentx');
  await highlight(page,'draft');
  await text(page,'template',normal);
}
export async function back(page){
  await page.click('#close');
  assert.equal(await page.locator('#draft .monaco-editor').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isHidden('section'));
  await text(page,'template',normal);
  return {template:normal,open:await page.locator('.monaco-editor').count()};
}
export async function peer(page){
  await page.click('#proof');
  await text(page,'copy',normal);
  assert.ok(await page.isVisible('#copy'));
  await page.click('#proof');
  assert.ok(await page.isHidden('#copy'));
  assert.equal(await page.locator('#copy .monaco-editor').count(),0);
  await edit(page,'template');
  await text(page,'template',normal+'x');
  await page.keyboard.press('Control+z');
  await text(page,'template',normal);
  await highlight(page,'template');
}
