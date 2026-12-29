import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const regular=globalThis.lab.services().get('selectors').get('regular');
    globalThis.__routeCheck={
      peer:new WeakRef(regular),field:new WeakRef(regular.$ele),
      box:new WeakRef(regular.$dropboxWrapper),seen:new WeakSet([regular])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services();
  const VirtualSelect=services.get('VirtualSelect'),selectors=services.get('selectors');
  const check=globalThis.__routeCheck,opened=role==='opened';
  function examine(id,expected){
    const item=selectors.get(id);
    if(!(item instanceof VirtualSelect)||item.$ele.virtualSelect!==item||
       !document.getElementById(id).contains(item.$ele)||item.$hiddenInput.name!==id||
       !item.$ele.isConnected||item.$dropboxWrapper.parentNode!==document.body||
       item.$dropboxWrapper.virtualSelect!==item||item.options.length!==240||
       item.selectedValues.join(',')!==expected||item.$hiddenInput.value!==expected)
      throw Error('invalid route selector '+id);
    return item;
  }
  if(selectors.size!==(opened?2:1)||selectors.has('trial')!==opened)
    throw Error('unexpected active routes');
  const regular=examine('regular','');
  if(regular!==check.peer.deref()||regular.$ele!==check.field.deref()||
     regular.$dropboxWrapper!==check.box.deref())throw Error('resident selector changed');
  if(!opened)return regular;
  const trial=examine('trial','B217');
  if(trial===regular||trial.$ele===regular.$ele||trial.$dropboxWrapper===regular.$dropboxWrapper)
    throw Error('selectors are not distinct');
  return trial;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(item=>{
      const check=globalThis.__routeCheck;
      if(check.seen.has(item))throw Error('reused trial selector');
      check.seen.add(item);
      check.trial=new WeakRef(item);
      check.input=new WeakRef(item.$ele);
      check.popup=new WeakRef(item.$dropboxWrapper);
    },handle);
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__routeCheck;
    const active=globalThis.lab.services().get('selectors');
    return !check.input.deref()?.isConnected&&!check.popup.deref()?.isConnected&&
      ![...active.values()].includes(check.trial.deref());
  }));
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
