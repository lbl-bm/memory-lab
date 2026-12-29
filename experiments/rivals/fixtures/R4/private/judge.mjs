import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const chart=globalThis.lab.services().get('chart');
    const view=chart.views[0],scale=view.geometries[0].getYScale();
    globalThis.__loads={
      chart:new WeakRef(chart),resident:new WeakRef(view),peer:new WeakRef(scale),
      seen:new WeakSet([view,scale])
    };
  });
}
export function subject(role){
  const chart=globalThis.lab.services().get('chart'),state=globalThis.__loads;
  const opened=role==='opened';
  if(chart!==state.chart.deref()||chart.destroyed||chart.views.length!==(opened?2:1)
    ||chart.views[0]!==state.resident.deref())throw Error('unexpected views');
  function rendered(view){
    const geometry=view.geometries[0],scale=geometry.getYScale();
    if(view.destroyed||view.parent!==chart||geometry.elements.length!==5
      ||scale!==geometry.scales.amount||scale!==view.getScaleByField('amount')
      ||scale.field!=='amount'||scale.min!==0||scale.max!==100)throw Error('invalid amount data');
    return scale;
  }
  const peer=rendered(chart.views[0]);
  if(peer!==state.peer.deref())throw Error('today scale replaced');
  if(!opened)return peer;
  const current=rendered(chart.views[1]);
  if(current===peer||current.constructor!==peer.constructor)throw Error('independent scales');
  return current;
}
export async function action(page,n){
  await ui.action(page,n);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(scale=>{
      const state=globalThis.__loads,view=state.chart.deref().views[1];
      if(state.seen.has(view)||state.seen.has(scale))throw Error('comparison reused');
      state.seen.add(view);
      state.seen.add(scale);
      state.open=new WeakRef(view);
    },h);
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
  await page.evaluate(()=>{
    const state=globalThis.__loads,old=state.open.deref();
    if(old&&(!old.destroyed||state.chart.deref().views.includes(old)))throw Error('comparison still active');
  });
}
