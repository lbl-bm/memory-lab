import assert from 'node:assert/strict';

const click=(page,where,action)=>page.click('#'+where+' [data-action='+action+']');
const selectRow=(page,where,title)=>page.locator('#'+where+' tbody').getByRole('button',{name:title}).click();
const totals=(page,where)=>page.locator('#'+where+' output').textContent();

async function cell(page,id,title,months,sum){
  const root=page.locator('#'+id);
  const row=root.locator('tr.selected');
  assert.ok(await row.isVisible());
  const state=await row.evaluate(r=>{
    const frame=r.closest('.viewport');
    const box=r.getBoundingClientRect(),view=frame.getBoundingClientRect();
    return {visible:box.top>=view.top-1&&box.bottom<=view.bottom+1,
      selected:r.querySelector('button').getAttribute('aria-pressed'),
      fields:[...r.cells].map(td=>td.textContent)};
  });
  assert.deepEqual(state,{visible:true,selected:'true',fields:[title,...months.map(String),sum+' 件']});
  assert.equal(await totals(page,id),title+' · '+sum+' 件');
  return state;
}
async function original(page,id){
  const root=page.locator('#'+id);
  assert.equal(await root.locator('select').inputValue(),'depot');
  assert.equal(await root.locator('input').isChecked(),false);
  assert.equal(await root.locator('.count').textContent(),'24 组');
  assert.ok(await root.locator('[data-action=undo]').isDisabled());
  assert.equal(await root.locator('tbody tr').count(),6);
  return cell(page,id,'仓库01',[256,272,288],816);
}
async function history(page,n){
  const list=page.locator('nav button');
  assert.equal(await list.count(),n);
  for(let i=1;i<=n;i++){
    const button=list.nth(i-1);
    assert.equal(await button.textContent(),'方案 '+i+' / 品类07 · 598件');
    await button.click();
    assert.equal(await page.getAttribute('#detail','data-key'),String(i));
    assert.equal(await page.textContent('#detail'),'188件 + 196件 + 214件 = 598件');
    assert.equal(await button.evaluate(b=>getComputedStyle(b).color),'rgb(165, 67, 27)');
  }
}

export async function setup(page){
  await page.locator('#resident tbody tr').first().waitFor();
  await history(page,0);
}
export async function action(page,n){
  await page.click('#open');
  assert.ok(await page.isDisabled('#open'));
  assert.ok(await page.isEnabled('#save'));
  assert.equal(await page.textContent('#trial h2'),'测算 '+(n+1));
  await original(page,'trial');
  await selectRow(page,'trial','仓库02');
  for(const id of ['trial','resident'])await cell(page,id,'仓库02',[272,288,304],864);
  await selectRow(page,'resident','仓库01');
  await original(page,'trial');
  await page.selectOption('#trial select','family');
  await cell(page,'trial','品类01',[300,324,348],972);
  await page.check('#trial input');
  assert.equal(await page.textContent('#trial .count'),'16 组');
  await cell(page,'trial','品类01',[92,100,108],300);
  await click(page,'trial','page');
  await selectRow(page,'trial','品类07');
  await cell(page,'trial','品类07',[188,196,204],588);
  await click(page,'trial','adjust');
  await cell(page,'trial','品类07',[188,196,214],598);
  await original(page,'resident');
}
export async function back(page,n){
  await page.click('#save');
  await page.locator('#open:enabled').waitFor();
  assert.ok(await page.isHidden('#trial'));
  assert.equal(await page.locator('#trial tbody tr').count(),0);
  await history(page,n+1);
}
export async function assertBaseline(page){
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#save'));
  assert.ok(await page.isHidden('#trial'));
  return original(page,'resident');
}
export async function peer(page){
  await click(page,'resident','adjust');
  await cell(page,'resident','仓库01',[256,272,298],826);
  await click(page,'resident','undo');
  await original(page,'resident');
}
