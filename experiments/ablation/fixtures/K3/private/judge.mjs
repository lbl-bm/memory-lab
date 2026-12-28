import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const {show,rehearsal}=globalThis.lab.services().get('venues');
    const original=show.tomselect;
    globalThis.__venueCheck={show:new WeakRef(show),rehearsal:new WeakRef(rehearsal),
      original:new WeakRef(original),seen:new WeakSet([original])};
  });
}
export function subject(role){
  const check=globalThis.__venueCheck;
  const {show,rehearsal}=globalThis.lab.services().get('venues');
  const opened=role==='opened';
  for(const field of [show,rehearsal]){
    if(!field.isConnected||field!==check[field.id].deref()||document.getElementById(field.id)!==field)
      throw Error('native field changed');
    const widget=field.tomselect;
    if(field===rehearsal&&!opened){
      if(Object.hasOwn(field,'tomselect')||field.value!=='hall')throw Error('cancel incomplete');
      continue;
    }
    if(!widget||widget.input!==field||widget.wrapper!==field.nextElementSibling||
      !widget.wrapper.isConnected||!widget.control_input.isConnected||
      !widget.dropdown.isConnected||widget.getValue()!==(field===show?'hall':'loft'))
      throw Error('inactive venue');
  }
  if(show.tomselect!==check.original.deref())throw Error('show replaced');
  if(opened&&(show.tomselect===rehearsal.tomselect||show.tomselect.constructor!==rehearsal.tomselect.constructor))
    throw Error('unexpected rehearsal control');
  return opened?rehearsal.tomselect:show.tomselect;
}
export async function action(page,n){
  await ui.action(page,n);
  const active=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(widget=>{
      const check=globalThis.__venueCheck;
      if(check.seen.has(widget))throw Error('reused rehearsal control');
      check.seen.add(widget);
      check.active=new WeakRef(widget);
    },active);
  }finally{await active.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const widget=globalThis.__venueCheck.active.deref();
    return !widget||(!widget.wrapper.isConnected&&!widget.dropdown.isConnected);
  }));
  const original=await page.evaluateHandle(subject,'peer');
  await original.dispose();
}
