import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const list=globalThis.lab.services().get('view')._runtime.subcontext;
    const main=list.find(g=>g.signals.parent.value.branch==='总店');
    if(!main||list.length!==2)throw Error('unexpected initial store count');
    globalThis.__stores={resident:new WeakRef(main),seen:new WeakSet(list)};
  });
}
export function subject(role){
  const list=globalThis.lab.services().get('view')._runtime.subcontext;
  const state=globalThis.__stores;
  const peer=state.resident.deref();
  if(!peer||!list.includes(peer)||peer.signals.parent.value.branch!=='总店')
    throw Error('resident store lost');
  if(role==='peer')return peer;
  const other=list.find(x=>x!==peer);
  if(list.length!==2||!other||other.signals.parent.value.branch!==document.querySelector('#branch').value||
    other.signals.choice.value!==0||peer.signals.choice.value!==2)throw Error('wrong store selection');
  return other;
}
export async function action(page,n){
  await ui.action(page,n);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert.equal(await page.evaluate(value=>{
      const s=globalThis.__stores;
      if(s.seen.has(value))return false;
      s.seen.add(value);
      return true;
    },h),true);
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const view=globalThis.lab.services().get('view'),list=view._runtime.subcontext;
    return list.length===2&&list.includes(globalThis.__stores.resident.deref())&&list.some(g=>g.signals.parent.value.branch==='全区基准')&&
      view.data('sales').length===6&&view.data('sales').every(d=>['总店','全区基准'].includes(d.branch));
  }),true);
}
