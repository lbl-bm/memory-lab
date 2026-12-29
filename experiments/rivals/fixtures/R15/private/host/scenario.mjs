import assert from 'node:assert/strict';

const step=id=>'#'+id+' [model-id="inspect"]';
const rect=id=>step(id)+' rect';
const mark=id=>step(id)+' > path';
async function layout(page,id){
  const links=[];
  for(const key of ['incoming','outgoing']){
    const path=page.locator('#'+id+' [model-id="'+key+'"] path').first();
    assert.ok(await path.evaluate(node=>node.isConnected&&node.getTotalLength()>50));
    const d=await path.getAttribute('d');
    assert.ok(d&&!d.includes('NaN'));
    links.push(d);
  }
  const box=await page.locator(rect(id)).boundingBox();
  assert.ok(box&&box.width>100&&box.height>35);
  return {box,links};
}
async function move(page,id){
  const start=await layout(page,id),button='#'+id+' button';
  const x=start.box.x+36,y=start.box.y+20;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y+60,{steps:6});
  await page.mouse.up();
  const after=await layout(page,id);
  assert.equal(after.box.y-start.box.y,60);
  after.links.forEach((value,i)=>assert.notEqual(value,start.links[i]));
  assert.ok(await page.isEnabled(button));
  await page.click(button);
  assert.ok(await page.isDisabled(button));
  assert.deepEqual(await layout(page,id),start);
}
async function select(page,id,label){
  assert.equal(await page.textContent('#'+id+' output'),'尚未标记');
  assert.equal(await page.locator(mark(id)).count(),0);
  assert.equal((await page.textContent(step(id)+' text')).replaceAll('\u00a0',' '),label);
  await page.locator(rect(id)).click({position:{x:24,y:16}});
  assert.ok(await page.isVisible(mark(id)));
  assert.equal(await page.textContent('#'+id+' output'),'检查点 '+label);
}
export async function setup(page){
  await select(page,'main','抽检');
}
export async function peer(page){
  await move(page,'main');
  assert.ok(await page.isVisible(mark('main')));
}
export async function action(page,n){
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.ok(await page.isEnabled('#close'));
  assert.equal(await page.textContent('#branch strong'),'返工单 '+(n+1));
  assert.ok(await page.isDisabled('#branch button'));
  await move(page,'branch');
  await select(page,'branch','复检 '+(n+1));
  assert.ok(await page.isVisible(mark('main')));
  assert.equal(await page.textContent('#main output'),'检查点 抽检');
}
export async function back(page){
  await page.click('#close');
  assert.equal(await page.locator('#branch [model-id]').count(),0);
  assert.equal(await page.textContent('#branch output'),'尚未标记');
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#close'));
  assert.ok(await page.isHidden('#branch'));
  assert.ok(await page.isDisabled('#main button'));
  assert.ok(await page.isVisible(mark('main')));
  assert.equal(await page.textContent('#main output'),'检查点 抽检');
  return layout(page,'main');
}
