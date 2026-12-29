import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const {plot,source}=services.get('charts').get('overview');
    const canvas=document.querySelector('#overview canvas');
    globalThis.__shiftCheck={
      doc:new WeakRef(services.get('shift')),ledger:new WeakRef(services.get('ledger')),
      peer:new WeakRef(plot),source:new WeakRef(source),canvas:new WeakRef(canvas),
      seen:new WeakSet([plot,source,canvas]),closed:0
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),state=globalThis.__shiftCheck;
  const chart=services.get('charts'),shift=services.get('shift'),Bokeh=services.get('Bokeh');
  const ledger=services.get('ledger'),opened=role==='opened';
  if(shift!==state.doc.deref()||ledger!==state.ledger.deref()||ledger.length!==state.closed||
    chart.size!==(opened?2:1)||shift.roots().length!==chart.size||Object.keys(Bokeh.index).length!==chart.size)
    throw Error('invalid shift workspace');
  function verify(id){
    const {plot,source}=chart.get(id),view=Bokeh.index[plot.id];
    const canvas=document.querySelector('#'+id+' canvas');
    if(!(plot instanceof Bokeh.Models('Plot'))||plot.document!==shift||!shift.roots().includes(plot)||
      shift.get_model_by_id(plot.id)!==plot||view.model!==plot||!canvas?.isConnected||!view.el.contains(canvas)||
      !plot.renderers.some(r=>r.data_source===source)||source.document!==shift)
      throw Error('invalid '+id+' model');
    return {plot,source,canvas};
  }
  const main=verify('overview');
  const values=[4,6,5,4,5,3,5];
  if(main.plot!==state.peer.deref()||main.source!==state.source.deref()||main.canvas!==state.canvas.deref()||
    main.source.selected.indices[0]!== (opened?5:6)||
    values.some((v,i)=>main.source.data.y[i]!==v+Number(i<state.closed)))throw Error('overview changed');
  if(!opened)return main.plot;
  const active=verify('review');
  if(active.plot!==state.current.deref()||active.plot===main.plot||active.source.selected.indices[0]!==1||
    active.source.data.y[1]!==values[state.closed]+1)throw Error('incorrect lot or correction');
  return active.plot;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{
    const state=globalThis.__shiftCheck;
    const {plot,source}=globalThis.lab.services().get('charts').get('review');
    const canvas=document.querySelector('#review canvas');
    if(state.closed!==n)throw Error('out of order');
    for(const value of [plot,source,canvas]){
      if(state.seen.has(value))throw Error('reused inspection');
      state.seen.add(value);
    }
    state.current=new WeakRef(plot);
    state.id=plot.id;
    state.canvasNow=new WeakRef(canvas);
  },n);
  const current=await page.evaluateHandle(subject,'opened');
  await current.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const state=globalThis.__shiftCheck,services=globalThis.lab.services();
    const shift=services.get('shift'),current=state.current.deref();
    state.closed++;
    return !services.get('charts').has('review')&&!services.get('Bokeh').index[state.id]&&
      !shift.get_model_by_id(state.id)&&!shift.roots().includes(current)&&!current?.document&&
      !state.canvasNow.deref()?.isConnected;
  }));
  const main=await page.evaluateHandle(subject,'peer');
  await main.dispose();
}
