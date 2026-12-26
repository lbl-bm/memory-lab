import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const tabs=globalThis.lab.services().get('tabs');
  const tab=role==='opened'?tabs.active:tabs.main;
  if(!tab.box.isConnected||!tab.terminal.buffer._onBufferChange._listeners.includes(tab.update))
    throw Error('inactive screen observer');
  return tab.update;
}
export async function back(page,n){
  await ui.back(page,n);
  const actual=await page.evaluate(()=>globalThis.lab.services().get('tabs').history.map(b=>b.normal.getLine(0).translateToString(true)));
  const count=Math.min(n+1,4);
  assert.deepEqual(actual,Array.from({length:count},(_,i)=>'Draft '+(n+2-count+i)));
}
