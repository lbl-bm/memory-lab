import assert from 'node:assert/strict';
const routes=['中区','东区','南区','西区','北区'];
const clickRoute=(page,id,index)=>page.locator('#'+id+' svg').click({position:{x:220,y:30+60*index}});
async function diagram(page,id,accepted,checking=false){
  const svg=page.locator('#'+id+' svg');
  assert.ok(await svg.isVisible());
  const state=await svg.evaluate(root=>({
    labels:[...root.querySelectorAll('text')].map(t=>t.textContent),
    lanes:[...root.querySelectorAll('path[stroke-width="10"]')].map(el=>el.getAttribute('stroke'))
  }));
  assert.deepEqual(state.labels,routes);
  assert.deepEqual(state.lanes,routes.map((_,i)=>i<accepted?'#188253':checking&&i===accepted?'#e56b22':'#336698'));
}
export async function setup(page){
  await page.locator('#inbound svg').waitFor();
  await clickRoute(page,'inbound',0);
  assert.equal(await page.textContent('#detail'),'中区 · 30 分钟');
}
export async function action(page,n){
  await page.click('#next');
  assert.ok(await page.isDisabled('#next'));
  assert.ok(await page.isDisabled('#accept'));
  assert.equal(await page.textContent('#status'),'预览 '+(n+1)+' · '+routes[n]);
  assert.equal(await page.textContent('#selection'),'');
  await diagram(page,'outbound',n,true);
  await clickRoute(page,'outbound',(n+1)%routes.length);
  assert.ok(await page.isDisabled('#accept'));
  await clickRoute(page,'outbound',n);
  assert.equal(await page.textContent('#selection'),routes[n]+' · 15 分钟');
  assert.ok(await page.isEnabled('#accept'));
  await diagram(page,'inbound',0);
}
export async function back(page,n){
  await page.click('#accept');
  assert.equal(await page.textContent('#status'),'已确认 '+(n+1)+' 条线路');
  assert.equal(await page.isDisabled('#next'),n+1===routes.length);
  await diagram(page,'outbound',n+1);
}
export async function assertBaseline(page){
  assert.ok(await page.isDisabled('#accept'));
  assert.equal(await page.textContent('#selection'),'');
  await diagram(page,'inbound',0);
  const detail=await page.textContent('#detail');
  assert.equal(detail,'中区 · 30 分钟');
  return {detail,boards:await page.locator('section svg').count()};
}
export async function peer(page){
  await clickRoute(page,'inbound',3);
  assert.equal(await page.textContent('#detail'),'西区 · 30 分钟');
  await clickRoute(page,'inbound',0);
  assert.equal(await page.textContent('#detail'),'中区 · 30 分钟');
}
