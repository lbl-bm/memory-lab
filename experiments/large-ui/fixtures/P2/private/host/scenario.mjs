import assert from 'node:assert/strict';

const suggestions='.ace_autocomplete:visible';
async function text(page,id,value){
  const editor=page.locator('#'+id+' .ace_text-layer');
  await editor.waitFor();
  const fields=id==='draft'?'warehouse wholesale':'dispatch deadline';
  await page.waitForFunction(({id,fields,value})=>{
    const lines=document.querySelectorAll('#'+id+' .ace_text-layer .ace_line');
    return lines.length===2&&lines[0].textContent.replaceAll('\u00a0',' ')===fields
      &&lines[1].textContent.trim()===value;
  },{id,fields,value});
  return [fields,value];
}
async function complete(page,id,word){
  await text(page,id,'');
  await page.locator('#'+id+' .ace_content').click({position:{x:8,y:8}});
  await page.keyboard.press('Control+End');
  await page.keyboard.type(word.slice(0,4));
  await text(page,id,word.slice(0,4));
  await page.keyboard.press('Control+Space');
  const option=page.locator(suggestions+' .ace_text-layer .ace_line').filter({hasText:word});
  await option.waitFor();
  await page.keyboard.press('Enter');
  await text(page,id,word);
  assert.equal(await page.locator(suggestions).count(),0);
}
export async function peer(page){
  await complete(page,'current','dispatch');
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Backspace');
  await text(page,'current','');
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  await page.click('#add');
  assert.ok(await page.isDisabled('#add'));
  assert.ok(await page.isEnabled('#discard'));
  assert.equal(await page.textContent('#draft h3'),'草稿 '+(n+1));
  await complete(page,'draft','warehouse');
  await text(page,'current','');
}
export async function back(page){
  await page.click('#discard');
  assert.equal(await page.locator('#draft .ace_editor').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#add'));
  assert.ok(await page.isDisabled('#discard'));
  assert.ok(await page.isHidden('#draft'));
  assert.equal(await page.locator(suggestions).count(),0);
  return text(page,'current','');
}
