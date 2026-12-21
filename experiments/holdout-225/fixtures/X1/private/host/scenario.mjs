import assert from 'node:assert/strict';

const click=(page,id)=>page.locator('#'+id).click();
const labels=page=>page.locator('#schedule .vis-label .vis-inner');
const task=(page,name)=>page.locator('#schedule .vis-item-content').filter({hasText:name});
const caption=page=>page.locator('output').textContent();
async function day(page,second,trial){
  const names=second?['通宵值守','咨询']:['布展','讲解','检票'];
  if(trial)names.push(second?'引导':'分流');
  for(const name of names)await task(page,name).waitFor();
  assert.deepEqual((await page.locator('#schedule .vis-item-content').allTextContents()).sort(),names.sort());
  assert.deepEqual(await labels(page).allTextContents(),trial?['展厅','服务台','增援班']:['展厅','服务台']);
  assert.equal(await page.locator('#first').isDisabled(),!second);
  assert.equal(await page.locator('#second').isDisabled(),second);
  assert.equal(await caption(page),'未选择任务');
}
async function select(page,name){
  await task(page,name).click();
  await page.locator('#schedule .vis-item.vis-selected').filter({hasText:name}).waitFor();
  assert.equal(await caption(page),name);
}
export async function setup(page){
  await page.locator('#schedule .vis-timeline').waitFor();
}
export async function assertBaseline(page){
  assert(await page.locator('#show').isEnabled());
  assert(await page.locator('#clear').isDisabled());
  await day(page,false,false);
  assert.equal(await page.locator('#schedule .vis-selected').count(),0);
  return {groups:await labels(page).allTextContents(),tasks:(await page.locator('#schedule .vis-item-content').allTextContents()).sort()};
}
export async function action(page){
  await click(page,'show');
  assert(await page.locator('#show').isDisabled());
  assert(await page.locator('#clear').isEnabled());
  await day(page,false,true);
  await select(page,'分流');
  await click(page,'second');
  await day(page,true,true);
  await select(page,'引导');
  await click(page,'first');
  await day(page,false,true);
}
export async function back(page){
  await click(page,'clear');
  await labels(page).filter({hasText:'增援班'}).waitFor({state:'detached'});
}
export async function peer(page){
  await click(page,'adjust');
  await task(page,'核验展品').waitFor();
  assert.equal(await task(page,'布展').count(),0);
  await click(page,'adjust');
  await day(page,false,false);
  await select(page,'布展');
  await click(page,'second');
  await day(page,true,false);
  await click(page,'first');
  await day(page,false,false);
}
