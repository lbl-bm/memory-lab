import assert from 'node:assert/strict';

async function selected(page,id,value){
  const panel=page.locator('#'+id);
  assert.equal(await panel.locator('.vscomp-hidden-input').inputValue(),value);
  assert.equal((await panel.locator('.vscomp-value').textContent()).trim(),value?'配送站 '+value:'选择站点');
}
async function choose(page,id,code){
  await selected(page,id,'');
  const panel=page.locator('#'+id);
  await panel.locator('.vscomp-toggle-button').click();
  const box=page.locator('.vscomp-dropbox-wrapper[aria-hidden="false"]');
  await box.locator('.vscomp-search-input:focus').waitFor();
  assert.equal(await panel.locator('[role=combobox]').getAttribute('aria-expanded'),'true');
  await page.keyboard.type(code);
  await box.locator('.vscomp-option').filter({hasText:'配送站 '+code}).click();
  await selected(page,id,code);
  assert.equal(await box.locator('.vscomp-option.selected').count(),1);
  await page.click('h2');
  await panel.locator('.vscomp-wrapper.closed').waitFor();
  assert.equal(await panel.locator('[role=combobox]').getAttribute('aria-expanded'),'false');
  assert.equal(await box.count(),0);
  await selected(page,id,code);
}
export async function peer(page){
  await choose(page,'regular','B132');
  await page.click('#regular .vscomp-clear-button');
  await selected(page,'regular','');
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  await page.click('#add');
  assert.ok(await page.isDisabled('#add'));
  assert.ok(await page.isEnabled('#discard'));
  assert.equal(await page.textContent('#trial h3'),'试排线路 '+(n+1));
  await choose(page,'trial','B217');
  await selected(page,'regular','');
}
export async function back(page){
  await page.click('#discard');
  assert.equal(await page.locator('#trial .vscomp-ele').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#add'));
  assert.ok(await page.isDisabled('#discard'));
  assert.ok(await page.isHidden('#trial'));
  assert.equal(await page.locator('.vscomp-dropbox-wrapper').count(),1);
  assert.equal(await page.locator('.vscomp-dropbox-wrapper[aria-hidden="false"]').count(),0);
  await selected(page,'regular','');
  return {title:await page.textContent('#regular h3'),value:await page.inputValue('#regular .vscomp-hidden-input')};
}
