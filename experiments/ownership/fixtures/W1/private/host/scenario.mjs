import assert from 'node:assert/strict';
const box=(page,section)=>page.locator('#'+section+' .select2-selection');
const search=page=>page.locator('.select2-dropdown .select2-search__field');
async function choose(page,section,name,value){
  await box(page,section).click();
  await search(page).fill(name[0]);
  await page.locator('.select2-results').getByText(name,{exact:true}).click();
  assert.equal(await search(page).count(),0);
  assert.equal(await page.locator('#'+section+' select').inputValue(),value);
  assert.equal(await box(page,section).textContent(),name);
}
async function dismiss(page,section){
  await box(page,section).click();
  assert.equal(await search(page).isVisible(),true);
  await page.click('h2');
  assert.equal(await search(page).count(),0);
}
export async function setup(page){await box(page,'destination').waitFor();}
export async function action(page){
  await page.getByRole('button',{name:'添加中转站'}).click();
  assert.equal(await page.locator('#via').inputValue(),'');
  assert.equal(await box(page,'transfer').textContent(),'输入站名');
  await choose(page,'transfer','西站','west');
  await dismiss(page,'transfer');
  assert.equal(await page.locator('#end').inputValue(),'east');
}
export async function back(page){
  await page.getByRole('button',{name:'移除中转站'}).click();
  assert.equal(await page.locator('#transfer select, #transfer .select2').count(),0);
}
export async function assertBaseline(page){
  const route=await page.locator('#route').evaluate(form=>Array.from(new FormData(form)));
  assert.deepEqual(route,[['end','east']]);
  assert.equal(await box(page,'destination').textContent(),'东站');
  assert.equal(await page.locator('.select2-selection').count(),1);
  assert.equal(await page.locator('.select2-dropdown').count(),0);
  assert.equal(await page.locator('#change').textContent(),'添加中转站');
  return {route};
}
export async function peer(page){
  await choose(page,'destination','北站','north');
  await dismiss(page,'destination');
  await choose(page,'destination','东站','east');
}
