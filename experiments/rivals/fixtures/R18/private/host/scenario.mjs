import assert from 'node:assert/strict';

const dispatcher=page=>page.getByPlaceholder('调度姓名');
const codes=page=>page.getByPlaceholder('运单号');
const notes=page=>page.getByPlaceholder('收货说明');
const saved=n=>n<0?'卸货区':'卸货区 '+(n+1)+' 号台';
const dispatch=page=>page.textContent('#dispatch');
async function edit(field,value){
  await field.fill(value);
  await field.press('Tab');
  assert.equal(await field.inputValue(),value);
}
async function rows(page,first,second,a,b){
  await codes(page).first().waitFor({state:'visible'});
  assert.equal(await codes(page).count(),2);
  assert.equal(await codes(page).first().inputValue(),first);
  assert.equal(await codes(page).last().inputValue(),second);
  assert.equal(await notes(page).first().inputValue(),a);
  assert.equal(await notes(page).last().inputValue(),b);
}
export async function peer(page){
  const before=await dispatch(page);
  await edit(dispatcher(page),'小易');
  assert.equal(await dispatch(page),before.replace(/^小安/,'小易'));
  await edit(dispatcher(page),'小安');
  assert.equal(await dispatch(page),before);
}
export async function setup(page){
  await dispatcher(page).waitFor({state:'visible'});
  await peer(page);
}
export async function action(page,n){
  await page.click('[title="Next"]');
  await rows(page,'CY-103','CY-104',saved(n-1),'三号仓');
  await edit(notes(page).first(),saved(n));
  assert((await dispatch(page)).includes('CY-103 '+saved(n)+' / '));
}
export async function back(page,n){
  await page.click('[title="Previous"]');
  await rows(page,'CY-101','CY-102','一层前台','后门岗亭');
  assert.equal(await dispatch(page),'小安 · CY-101 一层前台 / CY-102 后门岗亭 / CY-103 '+saved(n)+' / CY-104 三号仓');
}
export async function assertBaseline(page){
  await rows(page,'CY-101','CY-102','一层前台','后门岗亭');
  assert.equal(await dispatcher(page).inputValue(),'小安');
  return {dispatcher:await dispatcher(page).inputValue(),first:await codes(page).first().inputValue()};
}
