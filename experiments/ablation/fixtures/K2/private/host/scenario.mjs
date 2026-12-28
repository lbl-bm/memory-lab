import assert from 'node:assert/strict';

const toggle=(page,id)=>page.locator('#'+id+' [model-id="review"] rect').click({position:{x:12,y:14}});
async function diagram(page,id,lower){
  const panel=page.locator('#'+id);
  assert.ok(await panel.isVisible());
  const state=await panel.evaluate(root=>{
    const node=name=>root.querySelector('[model-id="'+name+'"]');
    const steps=['apply','review','send'].map(name=>{
      const g=node(name),r=g.querySelector('rect').getBoundingClientRect();
      return [g.textContent,r.width,r.height,r.x,r.y];
    });
    const arrows=['first','second'].map(name=>{
      const line=node(name).querySelector('path:not([stroke="transparent"])');
      const length=line.getTotalLength(),a=line.getPointAtLength(0),b=line.getPointAtLength(length);
      return [b.x>a.x+60,Math.sign(b.y-a.y)];
    });
    return {
      steps:steps.map(([label,w,h,x,y])=>[label,w,h,x-steps[0][3],y-steps[0][4]]),arrows
    };
  });
  assert.deepEqual(state.steps,[['申请',128,48,0,0],['复核',128,48,212,lower?50:-50],['出库',128,48,424,0]]);
  assert.deepEqual(state.arrows,[[true,lower?1:-1],[true,lower?-1:1]]);
  return state;
}
export async function setup(page){await page.locator('#current svg').first().waitFor();}
export async function action(page,n){
  await page.click('#try');
  assert.ok(await page.isDisabled('#try'));
  assert.ok(await page.isEnabled('#cancel'));
  assert.equal(await page.textContent('#trial h3'),'试排 '+(n+1));
  await diagram(page,'trial',false);
  await toggle(page,'trial');
  await diagram(page,'trial',true);
  await diagram(page,'current',false);
}
export async function back(page){
  await page.click('#cancel');
  assert.equal(await page.locator('#trial svg').count(),0);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#try'));
  assert.ok(await page.isDisabled('#cancel'));
  assert.ok(await page.isHidden('#trial'));
  return diagram(page,'current',false);
}
export async function peer(page){
  await toggle(page,'current');
  await diagram(page,'current',true);
  await toggle(page,'current');
  await diagram(page,'current',false);
}
