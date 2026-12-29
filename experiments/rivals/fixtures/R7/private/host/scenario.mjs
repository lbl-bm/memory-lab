import assert from 'node:assert/strict';

const rows=page=>page.locator('#rows tr').evaluateAll(list=>
  list.map(tr=>[...tr.cells].slice(1).map(td=>td.textContent)));
const base=['底座','2','120','240'],freight=['运费','1','20','20'];
const packed=[base,['包装','1','15','15'],freight,['配送小计','','','275']];
const unpacked=[base,freight,['配送小计','','','260']];
const total=(quantity,start)=>['含附件总价',String(quantity),'35',String(start+35*quantity)];
async function formula(page,index,value){
  await page.locator('#rows button').nth(index).click();
  assert.equal(await page.textContent('#formula'),value);
}
async function removePacking(page){
  assert.deepEqual(await rows(page),packed);
  await formula(page,3,'=D1+IFERROR(D2,0)+IFERROR(D3,0)');
  await page.click('#pack');
  assert.deepEqual(await rows(page),unpacked);
  await formula(page,0,'=B1*C1');
}
export async function setup(page){
  await removePacking(page);
}
export async function action(page,n){
  const quantity=n+2;
  assert.equal(await page.inputValue('#quantity'),'1');
  await page.fill('#quantity',String(quantity));
  await page.click('#quote');
  assert.deepEqual(await rows(page),[...unpacked,total(quantity,260)]);
  await formula(page,3,'=D3+B4*C4');
  assert.ok(await page.isDisabled('#restore'));
  assert.ok(await page.isDisabled('#quote'));
  assert.ok(await page.isEnabled('#pickup'));
}
export async function back(page,n){
  const quantity=n+2;
  await page.click('#pickup');
  assert.deepEqual(await rows(page),[base,['自提小计','','','240'],total(quantity,240)]);
  await formula(page,2,'=D2+B3*C3');
  await page.click('#delivery');
  assert.deepEqual(await rows(page),[...unpacked,total(quantity,260)]);
  await formula(page,3,'=D3+B4*C4');
  await page.click('#cancel');
  await formula(page,0,'=B1*C1');
}
export async function peer(page){
  await page.click('#restore');
  await removePacking(page);
}
export async function assertBaseline(page){
  const active=await rows(page);
  assert.deepEqual(active,unpacked);
  assert.equal(await page.textContent('#taxed'),'293.8');
  assert.equal(await page.textContent('#formula'),'=B1*C1');
  assert.equal(await page.inputValue('#quantity'),'1');
  for(const id of ['quote','quantity','restore'])assert.ok(await page.isEnabled('#'+id));
  for(const id of ['pack','pickup','delivery','cancel'])assert.ok(await page.isDisabled('#'+id));
  return {active};
}
