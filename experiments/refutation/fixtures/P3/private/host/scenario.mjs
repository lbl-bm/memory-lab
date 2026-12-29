import assert from 'node:assert/strict';

const gainAt=n=>125+25*(n%3);
const caption=(gain,fade,cursor)=>'增益 '+gain+'% · 淡出 '+fade+'% · 游标 '+cursor+'%';
async function readout(page,id,gain,fade,cursor){
  const output=page.locator('#'+id+' output');
  assert.ok(await output.isVisible());
  assert.equal(await output.textContent(),caption(gain,fade,cursor));
}
export async function setup(page){
  await page.locator('#main canvas').waitFor();
  assert.equal(await page.locator('#shelf button').count(),0);
}
export async function action(page,n){
  await page.click('#open');
  assert.ok(await page.locator('#open').isDisabled());
  assert.ok(await page.locator('#save').isEnabled());
  await readout(page,'compare',100,0,0);
  assert.ok(await page.locator('#compare .undo').isDisabled());
  await page.click('#compare canvas',{position:{x:480,y:56}});
  await readout(page,'main',100,0,75);
  await readout(page,'compare',100,0,75);
  for(let i=100;i<gainAt(n);i+=25)await page.click('#compare .boost');
  await page.click('#compare .fade');
  await readout(page,'compare',gainAt(n),40,75);
  await page.click('#compare .undo');
  await readout(page,'compare',gainAt(n),0,75);
  await page.click('#compare .fade');
  await readout(page,'compare',gainAt(n),40,75);
  await readout(page,'main',100,0,75);
}
export async function back(page,n){
  await page.click('#save');
  await page.locator('#open:enabled').waitFor();
  const buttons=page.locator('#shelf button');
  assert.equal(await buttons.count(),Math.min(6,n+1));
  for(let i=0;i<await buttons.count();i++){
    const row=buttons.nth(i);
    assert.equal(await row.textContent(),'方案 '+(n+1-i)+' · '+gainAt(n-i)+'% / 40%');
    assert.ok(await row.locator('canvas').isVisible());
  }
}
export async function assertBaseline(page){
  assert.ok(await page.locator('#open').isEnabled());
  assert.ok(await page.locator('#save').isDisabled());
  assert.equal(await page.locator('#stage section').count(),1);
  assert.equal(await page.locator('#compare').count(),0);
  assert.ok(await page.locator('#main .undo').isDisabled());
  await readout(page,'main',100,0,0);
  return {main:await page.locator('#main output').textContent(),editing:false};
}
export async function peer(page){
  await page.click('#main canvas',{position:{x:160,y:56}});
  await readout(page,'main',100,0,25);
  const buttons=page.locator('#shelf button');
  const count=await buttons.count();
  for(const index of new Set([0,count-1])){
    const button=buttons.nth(index);
    const number=Number((await button.textContent()).match(/方案 (\d+)/)[1]);
    await button.locator('canvas').click();
    await readout(page,'main',gainAt(number-1),40,25);
    await page.click('#main .undo');
    await readout(page,'main',100,0,25);
  }
  await page.click('#home');
  await readout(page,'main',100,0,0);
}
