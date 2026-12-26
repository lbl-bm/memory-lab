import assert from 'node:assert/strict';

async function plain(sheet,day){
  const rows=await sheet.locator('.slick-row').evaluateAll(nodes=>nodes
    .sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)
    .map(node=>node.textContent));
  const offset=day==='今日'?10:0;
  assert.deepEqual(rows,Array.from({length:6},(_,id)=>(id%2?'南仓':'北仓')+day+'-'+(id+1)+(20+offset+id)));
  assert.equal(await sheet.locator('.slick-dropped-grouping').count(),0);
  return rows;
}
async function group(sheet){
  const header=sheet.locator('.slick-header-column').filter({hasText:'仓库'});
  await header.dragTo(sheet.locator('.slick-placeholder'));
  await sheet.locator('.slick-dropped-grouping-title').waitFor();
  assert.equal(await sheet.locator('.slick-dropped-grouping-title').textContent(),'仓库');
  const rows=sheet.locator('.slick-row');
  assert.equal(await rows.count(),8);
  const toggle=sheet.locator('.slick-group-toggle-all');
  await toggle.click();
  assert.deepEqual((await rows.allTextContents()).sort(),['北仓','南仓']);
  await toggle.click();
  assert.equal(await rows.count(),8);
}
export async function setup(page){
  await page.locator('#today .slick-row').first().waitFor();
}
export async function action(page){
  await page.getByRole('button',{name:'对比昨日'}).click();
  const sheet=page.locator('#yesterday');
  await plain(sheet,'昨日');
  await group(sheet);
  await plain(page.locator('#today'),'今日');
}
export async function back(page){
  await page.getByRole('button',{name:'关闭对比'}).click();
  assert.equal(await page.locator('#yesterday').count(),0);
}
export async function assertBaseline(page){
  assert.equal(await page.locator('article section').count(),1);
  assert.equal(await page.locator('#compare').textContent(),'对比昨日');
  return {rows:await plain(page.locator('#today'),'今日')};
}
export async function peer(page){
  const sheet=page.locator('#today');
  await group(sheet);
  await sheet.locator('.slick-groupby-remove').click();
  await plain(sheet,'今日');
}
