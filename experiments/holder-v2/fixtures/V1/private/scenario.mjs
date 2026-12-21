import assert from 'node:assert/strict';
import * as steps from '../public/scenario.mjs';
export { setup, action, assertBaseline, peer } from '../public/scenario.mjs';

export function subject(role) {
  const current=globalThis.lab.current();
  if (current?.resource?.path!==(role==='peer'?'/notes.txt':'/draft.txt') || current.isDisposed()) throw Error('unexpected active document');
  return current;
}

export async function back(page,index) {
  await page.evaluate(()=>{globalThis.lab.leaving=new WeakRef(globalThis.lab.current());});
  await steps.back(page,index);
  await page.waitForFunction(()=>!lab.leaving.deref() || lab.leaving.deref().isDisposed());
  assert.ok(await page.evaluate(()=>lab.leaving.deref()!==lab.current()));
}

export function anchors() {
  const [editor,groups,history,models,files]=globalThis.lab.roots();
  return {editor,groups,history,models,files};
}
