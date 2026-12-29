import assert from 'node:assert/strict';

const text=(page,name)=>page.locator('#'+name+'-body');
const tool=(page,name,label)=>page.locator('#'+name+'-bar button[aria-label="'+label+'"]');
const version=n=>'Returns '+n;
async function saved(page,name){
  await page.waitForFunction(name=>document.querySelector('#'+name+' output').textContent==='已备份',
    name,{timeout:3500});
}
export async function setup(page){
  await page.waitForSelector('#open:enabled');
  assert.ok(await text(page,'shipping').isEditable());
  assert.ok(await tool(page,'shipping','Bold').isVisible());
}
export async function action(page,n){
  await page.click('#open');
  await page.waitForSelector('#close:enabled');
  assert.ok(await page.isDisabled('#open'));
  const body=text(page,'returns'),restore=tool(page,'returns','Restore last draft');
  assert.ok(await body.isEditable());
  assert.equal(await body.innerText(),'Returns');
  assert.equal(await restore.isDisabled(),n===0);
  if(n){
    await restore.click();
    assert.equal(await body.innerText(),version(n));
    assert.equal(await body.locator('strong').innerText(),version(n));
  }
  await body.click();
  await page.keyboard.press('Control+a');
  if(n)await page.keyboard.press('Control+b');
  await page.keyboard.type(version(n+1));
  assert.equal(await body.innerText(),version(n+1));
  assert.equal(await body.locator('strong').count(),0);
  await page.keyboard.press('Control+a');
  await tool(page,'returns','Bold').click();
  assert.equal(await body.locator('strong').innerText(),version(n+1));
  await saved(page,'returns');
  assert.ok(await restore.isEnabled());
  assert.equal(await text(page,'shipping').innerText(),'Shipping');
}
export async function back(page){
  await page.click('#close');
  assert.ok(await page.isHidden('#returns'));
  assert.equal(await text(page,'returns').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isHidden('#returns'));
  const live=text(page,'shipping');
  assert.ok(await live.isEditable());
  assert.equal(await live.innerText(),'Shipping');
  return {articles:await page.locator('article').count(),text:await live.innerText()};
}
export async function peer(page){
  const live=text(page,'shipping');
  await live.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('!');
  assert.equal(await live.innerText(),'Shipping!');
  await saved(page,'shipping');
  assert.ok(await tool(page,'shipping','Restore last draft').isEnabled());
  await tool(page,'shipping','Undo').click();
  assert.equal(await live.innerText(),'Shipping');
}
