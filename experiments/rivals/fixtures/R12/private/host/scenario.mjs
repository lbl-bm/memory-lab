import assert from 'node:assert/strict';

const clickBoard=(page,x)=>page.locator('#view').click({position:{x,y:180}});
export async function setup(page){
  await page.locator('#open:enabled').waitFor();
  await peer(page);
}
export async function action(page,n){
  const code='B'+(101+n);
  await page.click('#open');
  await page.locator('#close:enabled').waitFor();
  assert.ok(await page.isDisabled('#open'));
  assert.equal(await page.textContent('#preview'),code+' · 浅色');
  await clickBoard(page,600);
  assert.equal(await page.textContent('#preview'),code+' · 深色');
  assert.equal(await page.textContent('#reference'),'标准板 · 浅色');
}
export async function back(page){
  await page.click('#close');
  await clickBoard(page,600);
  assert.equal(await page.textContent('#preview'),'未选样');
}
export async function peer(page){
  await clickBoard(page,200);
  assert.equal(await page.textContent('#reference'),'标准板 · 深色');
  await clickBoard(page,200);
  assert.equal(await page.textContent('#reference'),'标准板 · 浅色');
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isVisible('#view'));
  assert.equal(await page.textContent('#preview'),'未选样');
  assert.equal(await page.textContent('#reference'),'标准板 · 浅色');
  return {canvases:await page.locator('canvas').count(),label:await page.textContent('#reference')};
}
