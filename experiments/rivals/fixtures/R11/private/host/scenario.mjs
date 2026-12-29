import assert from 'node:assert/strict';

const rows=(page,id)=>page.locator('#'+id+' .ht_master tbody tr');
const cell=(page,id,row,col)=>rows(page,id).nth(row).locator('td').nth(col);
async function value(page,id,row,col,expected){
  await cell(page,id,row,col).filter({hasText:new RegExp('^'+expected+'$')}).waitFor({timeout:2000});
}
async function edit(page,id,row,num){
  await cell(page,id,row,1).dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(String(num));
  await page.keyboard.press('Enter');
  await value(page,id,row,1,num);
}
export async function peer(page){
  for(const rate of [5,3]){
    await edit(page,'rates',0,rate);
    await value(page,'rates',0,3,100*rate+20);
    await value(page,'routes',0,3,(40*rate+20)*2);
    await value(page,'routes',1,3,270);
  }
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  const num=n+1,miles=100+num,total=(miles*3+20)*3;
  await page.click('#preview');
  await value(page,'routes',2,0,'增派 '+num);
  assert.equal(await page.textContent('#plan'),'备选方案 '+num);
  assert.ok(await page.isDisabled('#preview'));
  assert.ok(await page.isEnabled('#restore'));
  await value(page,'routes',2,3,((80+num)*3+20)*3);
  await edit(page,'routes',2,miles);
  await value(page,'routes',2,3,total);
  await cell(page,'routes',2,3).click();
  assert.equal(await page.textContent('#charge'),'增派 '+num+'　'+total+' 元');
  await value(page,'rates',0,3,320);
}
export async function back(page){
  await page.click('#restore');
  await page.locator('#preview:enabled').waitFor();
  assert.equal(await rows(page,'routes').count(),2);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#preview'));
  assert.ok(await page.isDisabled('#restore'));
  assert.equal(await page.textContent('#plan'),'常规班次');
  assert.equal(await page.textContent('#charge'),'');
  const data={};
  for(const id of ['rates','routes'])data[id]=await rows(page,id).locator('td').allTextContents();
  assert.deepEqual(data.rates,['厢式车','3','20','320','平板车','4','30','430']);
  assert.deepEqual(data.routes,['东站','40','2','280','南港','60','1','270']);
  return data;
}
