import assert from 'node:assert/strict';
export async function setup(){}
export async function peer(page){assert(await page.evaluate(()=>globalThis.inspectLedger()));}
export async function action(page,n){
  await page.click('#choose');
  assert.equal(await page.textContent('output'),String(n+1));
}
export async function back(page){await page.click('#return');}
export async function assertBaseline(page){
  assert.equal(await page.textContent('output'),'');
  await peer(page);
  return {ready:true};
}
