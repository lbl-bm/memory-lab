import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const original=globalThis.lab.services().get('drawings').get('original');
    globalThis.__plans={peer:new WeakRef(original),nav:new WeakRef(original.navigator),seen:new WeakSet([original])};
  });
}
export function subject(role){
  const services=globalThis.lab.services(),views=services.get('drawings'),state=globalThis.__plans;
  function verify(id){
    const view=views.get(id);
    if(!(view instanceof services.get('OpenSeadragon').Viewer)||!view.isOpen()||
      view.element!==document.querySelector('#'+id+' .drawing')||
      !view.canvas.isConnected||!view.navigator.element.isConnected)throw Error('wrong viewer');
    return view;
  }
  const main=verify('original');
  if(main!==state.peer.deref()||main.navigator!==state.nav.deref())throw Error('resident viewer changed');
  if(role==='peer'){
    if(views.size!==1||views.has('revision'))throw Error('revision still open');
    return main;
  }
  const rev=verify('revision');
  if(views.size!==2||rev===main||rev.navigator===main.navigator||rev.viewport.getCenter(true).x<=0.6)
    throw Error('wrong revision');
  return rev;
}
export async function action(page,n){
  await ui.action(page,n);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert(await page.evaluate(v=>{
      const state=globalThis.__plans;
      if(state.seen.has(v))return false;
      state.seen.add(v);
      state.canvas=new WeakRef(v.canvas);
      return true;
    },h));
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert(await page.evaluate(()=>!globalThis.__plans.canvas.deref()?.isConnected));
  const h=await page.evaluateHandle(subject,'peer');
  await h.dispose();
}
