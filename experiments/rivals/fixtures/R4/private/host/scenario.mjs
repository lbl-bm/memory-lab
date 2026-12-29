import assert from 'node:assert/strict';
const plans=['东区早班','东区午班','西区早班','西区午班','机动班'];
const amounts=[[32,60,43,75,50],[15,40,71,82,67],[57,83,45,32,56],[22,60,82,76,53],[50,70,65,82,60]];
const actual=[25,75,100,50,40],slots=['08时','10时','12时','14时','16时'];
const bars=page=>page.locator('#loads svg [fill="#336998"]');
const dots=page=>page.locator('#loads svg [fill="#d75013"]');
async function reading(page,i,plan,slot){
  assert.equal(await page.textContent('#actual'),slots[i]+' · '+actual[i]+' 件');
  assert.equal(await page.textContent('#estimate'),plan==null?'':slots[slot]+' · '+amounts[plan][slot]+' 件');
  assert.equal(await page.textContent('#difference'),i===slot?(amounts[plan][slot]-actual[i])+' 件':'');
}
async function inspect(page,i){
  const bar=bars(page).nth(i);
  const box=await bar.boundingBox();
  await bar.click({position:{x:box.width/2,y:box.height-8}});
}
async function diagram(page,plan){
  const open=plan!=null;
  assert.equal(await page.isDisabled('#plan'),open);
  assert.equal(await page.isDisabled('#show'),open);
  assert.equal(await page.isEnabled('#close'),open);
  assert.equal(await page.locator('#loads svg').count(),1);
  assert.equal(await bars(page).count(),5);
  assert.equal(await dots(page).count(),open?5:0);
  const labels=await page.locator('#loads svg text').allTextContents();
  assert.deepEqual(labels.filter(t=>slots.includes(t)),slots);
  const unit=(await bars(page).nth(2).boundingBox()).height/100;
  assert(unit>1);
  for(let i=0;i<5;i++){
    const box=await bars(page).nth(i).boundingBox();
    assert.ok(Math.abs(box.height-unit*actual[i])<1,'today bar height');
    if(open){
      const p=await dots(page).nth(i).boundingBox();
      assert.ok(Math.abs(p.x+p.width/2-box.x-box.width/2)<1,'aligned time');
      assert.ok(Math.abs(p.y+p.height/2-(box.y+box.height-unit*amounts[plan][i]))<1,'same units');
    }
  }
}
export async function setup(page){
  await page.locator('#loads svg').waitFor();
  await diagram(page);
  await inspect(page,0);
}
export async function action(page,n){
  await page.selectOption('#plan',plans[n]);
  await page.click('#show');
  await diagram(page,n);
  await reading(page,0);
  await dots(page).nth(2).click();
  await reading(page,0,n,2);
  await inspect(page,2);
  await reading(page,2,n,2);
  await dots(page).nth(3).click();
  await reading(page,2,n,3);
  await inspect(page,3);
  await reading(page,3,n,3);
}
export async function back(page,n){
  await page.click('#close');
  assert.equal(await page.inputValue('#plan'),plans[n]);
  await diagram(page);
  await reading(page,3);
  await inspect(page,0);
}
export async function assertBaseline(page){
  await diagram(page);
  await reading(page,0);
  return {bars:await bars(page).count(),reading:await page.textContent('#actual')};
}
export async function peer(page){
  await inspect(page,4);
  await reading(page,4);
  await inspect(page,0);
  await reading(page,0);
}
