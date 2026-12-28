import assert from 'node:assert/strict';

const current=['巡检时间 17:30','东区门窗已检查','钥匙交到值班室'];
const previous=['巡检时间 09:00','西区照明待复查','材料放在服务台'];
async function verify(pane,lines){
  const text=await pane.locator('.ce-paragraph').allTextContents();
  assert.deepEqual(text,lines);
  const counter=await pane.locator('output').textContent();
  assert.equal(counter,lines.join('').length+' 字');
  assert.equal(await pane.locator('.ce-block--selected').count(),0);
  return {text,counter};
}
async function edit(page,pane,lines){
  await verify(pane,lines);
  const end=pane.locator('.ce-paragraph').last();
  await end.click();
  await page.keyboard.press('End');
  await page.keyboard.insertText('旁');
  const updated=[...lines.slice(0,2),lines[2]+'旁'];
  await verify(pane,updated);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+a');
  assert.deepEqual(await pane.locator('.ce-block--selected .ce-paragraph').allTextContents(),updated);
  await page.keyboard.press('Escape');
  await verify(pane,updated);
}
export async function setup(page){
  await page.locator('#compare:enabled').waitFor();
}
export async function action(page){
  await page.getByRole('button',{name:'对照上一班'}).click();
  await page.getByRole('button',{name:'关闭对照'}).waitFor();
  await edit(page,page.locator('#previous'),previous);
  await verify(page.locator('#current'),current);
}
export async function back(page){
  await page.getByRole('button',{name:'关闭对照'}).click();
  assert.equal(await page.locator('#previous').count(),0);
}
export async function assertBaseline(page){
  assert.equal(await page.locator('article section').count(),1);
  assert.equal(await page.locator('#compare').textContent(),'对照上一班');
  return verify(page.locator('#current'),current);
}
export async function peer(page){
  const pane=page.locator('#current');
  await edit(page,pane,current);
  await pane.locator('.ce-paragraph').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await verify(pane,current);
}
