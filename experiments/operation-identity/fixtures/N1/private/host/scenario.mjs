import assert from 'node:assert/strict';
const stacks=page=>page.locator('#workspace .lm_stack');
const visible=stack=>stack.locator('article:visible').textContent();
async function inspect(page,stack,label){
  assert.equal(await visible(stack),label+' · 正文');
  await stack.locator('.lm_tabs').getByText('批注',{exact:true}).click();
  assert.equal(await visible(stack),label+' · 批注');
  const list=stack.locator('.lm_tabdropdown_list');
  await stack.locator('.lm_controls .lm_tabdropdown').click();
  assert.equal(await list.isVisible(),true);
  assert.ok((await list.textContent()).includes('交接记录'));
  await page.click('h2');
  assert.equal(await list.isVisible(),false);
}
export async function setup(page){await stacks(page).nth(1).waitFor();}
export async function action(page,n){
  await page.click('#open');
  assert.equal(await stacks(page).count(),3);
  await inspect(page,stacks(page).nth(2),'校样 '+(n+1));
}
export async function back(page){
  await stacks(page).nth(2).locator('.lm_controls .lm_close').click();
  assert.equal(await stacks(page).count(),2);
}
export async function assertBaseline(page){
  assert.equal(await stacks(page).count(),2);
  assert.equal(await page.locator('.lm_tabdropdown_list:visible').count(),0);
  const pages=await page.locator('#workspace article:visible').allTextContents();
  assert.deepEqual(pages,['原稿 · 正文','资料 · 索引']);
  return {pages};
}
export async function peer(page){
  const main=stacks(page).first();
  await inspect(page,main,'原稿');
  await main.locator('.lm_tabs').getByText('正文',{exact:true}).click();
  assert.equal(await visible(main),'原稿 · 正文');
}
