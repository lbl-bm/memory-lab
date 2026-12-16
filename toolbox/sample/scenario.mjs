import assert from 'node:assert/strict';

const state=page=>page.evaluate(()=>globalThis.demo.state());
export async function setup(page) {
  await page.locator('#open').waitFor();
  assert.deepEqual(await state(page),{opened:false,peer:true,actions:0,peerChanges:0,closes:0});
}
export async function assertBaseline(page) {
  const s=await state(page);
  assert(!s.opened && s.peer && s.actions===s.closes);
  assert.equal(await page.locator('#draft > *').count(),0);
  return {opened:s.opened,peer:s.peer};
}
export async function action(page,n) {
  await page.locator('#open').click();
  assert((await state(page)).opened);
  await page.locator('#change').click();
  assert.equal((await state(page)).actions,n+1);
}
export async function back(page,n) {
  await page.locator('#close').click();
  assert.equal((await state(page)).closes,n+1);
}
export async function peer(page) {
  const before=(await state(page)).peerChanges;
  await page.locator('#peer').click();
  assert.equal((await state(page)).peerChanges,before+1);
}
// This function is evaluated in the page. It must not capture Node values.
export function subject(role) { return globalThis.demo.subject(role); }
