import assert from 'node:assert/strict';

const readings=[4,6,5,4,5,3,5];
const lot=i=>'C'+(101+i),team=i=>i%2?'乙班':'甲班';
const tab=id=>'[data-tab="'+id+'"]';
async function pick(page,id,i,value){
  const width=id==='overview'?100:175;
  const x=Math.round(10+(i+0.5)*width),y=210-value*20;
  await page.locator('#'+id+' .bk-canvas-events').click({position:{x,y}});
  const label=id==='overview'?lot(i):['08:00','09:00'][i];
  await page.locator('#'+id+' output').filter({hasText:label+' · '+value+' °C'}).waitFor({timeout:2000});
}
async function edit(page,value){
  await page.fill('#reading',String(value));
  await page.click('#apply');
  assert.equal(await page.textContent('#review output'),'09:00 · '+value+' °C');
  assert.ok(await page.isEnabled('#undo'));
}
async function history(page,count){
  assert.deepEqual(await page.locator('#ledger li').allTextContents(),
    readings.slice(0,count).map((v,i)=>[lot(i),'09:00',v+1+' °C',team(i)].join(' · ')));
}
export async function peer(page){
  await pick(page,'overview',5,3);
  await pick(page,'overview',6,5);
}
export async function setup(page){await peer(page);}
export async function action(page,n){
  const value=readings[n];
  await pick(page,'overview',n,value);
  await page.click('#open');
  assert.equal(await page.textContent('#review h3'),lot(n)+' 分时温度（°C）');
  assert.equal(await page.textContent('#review output'),'点选测点');
  assert.ok(await page.isDisabled('#undo'));
  await pick(page,'review',0,value-1);
  await pick(page,'review',1,value);
  await edit(page,value+2);
  await page.click(tab('overview'));
  await pick(page,'overview',5,3);
  assert.ok(await page.isDisabled('#open'));
  await page.click(tab('review'));
  assert.equal(await page.inputValue('#reading'),String(value+2));
  await page.click('#undo');
  assert.ok(await page.isDisabled('#undo'));
  assert.equal(await page.inputValue('#reading'),String(value));
  await edit(page,value+1);
  await page.click(tab('handover'));
  assert.equal(await page.textContent('#pending'),lot(n)+' · 09:00 · '+(value+1)+' °C');
  assert.ok(await page.isEnabled('#accept'));
  await history(page,n);
  await page.selectOption('#team',team(n));
}
export async function back(page,n){
  await page.click('#accept');
  assert.ok(await page.isDisabled(tab('review')));
  assert.equal(await page.locator('#review canvas').count(),0);
  await pick(page,'overview',n,readings[n]+1);
  assert.ok(await page.isDisabled('#open'));
  await page.click(tab('handover'));
  assert.equal(await page.textContent('#pending'),'暂无更正');
  assert.ok(await page.isDisabled('#accept'));
  await history(page,n+1);
  await page.click(tab('overview'));
  await pick(page,'overview',6,5);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled(tab('review')));
  assert.ok(await page.isVisible('#overview canvas'));
  assert.ok(await page.isHidden('#handover'));
  assert.ok(await page.isHidden('#review'));
  const text=await page.textContent('#overview output');
  assert.equal(text,'C107 · 5 °C');
  return {text};
}
