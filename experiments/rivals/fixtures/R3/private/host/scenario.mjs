import assert from 'node:assert/strict';
const names=['总店','东街','南门','西路','北站','滨江','全区基准'];
const sales=[[42,68,54],[62,35,46],[45,50,39],[33,65,47],[58,39,61],[37,59,49],[48,51,52]];
const products=['咖啡','茶饮','果汁'];
const bars=page=>page.locator('#report svg .columns path');
async function click(page,shop,slot){
  const counter=page.locator('#report svg .counter');
  const old=Number((await counter.textContent()).match(/\d+/)[0]);
  await bars(page).nth(shop*3+slot).click();
  await page.waitForFunction(n=>document.querySelector('#report svg .counter').textContent==='查询 '+n+' 次',old+1);
}
async function check(page,first,branch=0,second=-1){
  const expected=(branch?[0,branch]:[0]).map((index,i)=>{
    const slot=i?second:first;
    return {
      title:names[index],
      quantity:slot<0?'':products[slot]+' · '+sales[index][slot]+' 杯',
      colors:products.map((_,j)=>slot===j?'#e87020':'#317596'),
      heights:sales[index].map(v=>v*2),labels:products
    };
  });
  await page.waitForFunction(want=>{
    const groups=[...document.querySelectorAll('#report svg .totals')];
    return groups.length===want.length && groups.every((g,i)=>g.textContent===want[i].quantity);
  },expected);
  const actual=await page.locator('#report svg').evaluate(svg=>
    [...svg.querySelectorAll('.columns')].map((g,i)=>{
      const paths=[...g.querySelectorAll('path')];
      return {
        title:svg.querySelectorAll('.headings')[i].textContent,
        quantity:svg.querySelectorAll('.totals')[i].textContent,
        colors:paths.map(p=>p.getAttribute('fill')),
        heights:paths.map(p=>p.getBBox().height),
        labels:[...svg.querySelectorAll('.captions')[i].querySelectorAll('text')].map(t=>t.textContent)
      };
    }));
  assert.deepEqual(actual,expected);
  return actual;
}
export async function setup(page){
  await page.locator('#report svg').waitFor();
  await check(page,-1,6);
  await click(page,1,1);
  await click(page,0,0);
  await check(page,0,6,1);
}
export async function action(page,n){
  await page.click('#average');
  await page.waitForSelector('#add:enabled');
  await check(page,0);
  const store=n+1;
  await page.selectOption('#branch',names[store]);
  await page.click('#add');
  await page.waitForSelector('#remove:enabled');
  assert.ok(await page.isDisabled('#add'));
  assert.ok(await page.isDisabled('#branch'));
  await check(page,0,store);
  await click(page,1,1);
  await check(page,0,store,1);
  await click(page,0,2);
  await check(page,2,store,1);
  await click(page,1,0);
  await check(page,2,store,0);
}
export async function back(page){
  await page.click('#remove');
  await page.waitForSelector('#add:enabled');
  await check(page,2);
  await page.click('#average');
  await page.waitForSelector('#average:enabled');
  await check(page,2,6);
  await click(page,1,1);
  await check(page,2,6,1);
  await click(page,0,0);
  await check(page,0,6,1);
}
export async function assertBaseline(page){
  assert.ok(await page.isDisabled('#add'));
  assert.ok(await page.isEnabled('#average'));
  assert.ok(await page.isEnabled('#branch'));
  assert.ok(await page.isDisabled('#remove'));
  return {stores:await check(page,0,6,1)};
}
export async function peer(page){
  await click(page,0,1);
  await check(page,1,6,1);
  await click(page,0,0);
  await check(page,0,6,1);
}
