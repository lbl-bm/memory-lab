import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const fields=globalThis.lab.services().get('fields');
  const name=role==='opened'?'via':'end';
  const field=fields.get(name);
  const input=field.$element;
  const select=document.querySelector('#'+name);
  if(fields.size!==(name==='via'?2:1)||input.length!==1||input[0]!==select||
     input.data('select2')!==field||field.$container[0]!==select.nextElementSibling||
     !field.$container[0].isConnected||select.value!==(name==='via'?'west':'east'))
    throw Error('inactive station selector');
  return input;
}
export async function back(page,n){
  await ui.back(page,n);
  assert.deepEqual(await page.evaluate(()=>Array.from(globalThis.lab.services().get('fields').keys())),['end']);
}
