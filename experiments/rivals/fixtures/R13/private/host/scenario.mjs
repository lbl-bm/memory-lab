import assert from 'node:assert/strict';
const item=(page,label)=>page.locator('.el-tree').getByText(label,{exact:true}).filter({visible:true});
const click=(page,label)=>item(page,label).first().click({timeout:1600});
const show=async page=>{
  await page.locator('.el-select__wrapper').click({timeout:1600});
  await item(page,'值班组').first().waitFor({timeout:1500});
};
async function expand(page,group,child){
  const parent=page.locator('.el-tree-node').filter({has:page.getByText(group,{exact:true})}).first();
  if(await parent.getAttribute('aria-expanded',{timeout:1600})!=='true')await click(page,group);
  await item(page,child).first().waitFor({timeout:1400});
}
async function collapsed(page,child){
  await page.getByText(child,{exact:true}).filter({visible:true}).first().waitFor({state:'hidden',timeout:1300});
}
export async function peer(page){
  await show(page);
  await expand(page,'夜班组','小博');
  await expand(page,'值班组','小易');
  await collapsed(page,'小博');
  await click(page,'小易');
  assert.equal(await page.textContent('#assigned'),'当前派给 小易');
  await show(page);
  await expand(page,'值班组','小安');
  await click(page,'小安');
  await collapsed(page,'夜班组');
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  await page.click('#next');
  for(const number of [2*n+1,2*n+2]){
    await show(page);
    await expand(page,'值班组','小易');
    await expand(page,'支援 '+number,'调度员 '+number);
    await collapsed(page,'小易');
    if(number%2){
      await page.keyboard.press('Escape');
      await collapsed(page,'夜班组');
      await page.click('#next',{timeout:1600});
    }else{
      await click(page,'调度员 '+number);
      assert.equal(await page.textContent('#assigned'),'当前派给 调度员 '+number);
    }
  }
  await collapsed(page,'夜班组');
}
export async function back(page){
  await page.click('#cancel');
  await show(page);
  await expand(page,'值班组','小安');
  assert.equal(await page.getByText(/^支援 /).count(),0);
  await click(page,'小安');
  await collapsed(page,'夜班组');
}
export async function assertBaseline(page){
  assert.equal(await page.textContent('#assigned'),'当前派给 小安');
  assert(await page.isDisabled('#cancel'));
  assert.equal(await page.textContent('#next'),'查找支援');
  return {owner:await page.textContent('#assigned')};
}
