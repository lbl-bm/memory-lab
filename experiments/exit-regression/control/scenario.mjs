import assert from 'node:assert/strict';
export async function setup(){}
export async function action(page){await page.evaluate(()=>globalThis.enter());}
export async function back(page){await page.evaluate(()=>globalThis.leave());}
export async function peer(page){assert(await page.evaluate(()=>globalThis.ready()));}
export async function assertBaseline(page){
  await peer(page);
  return {ready:true};
}
