import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const boards=globalThis.lab.services().get('boards');
    const data=chart=>chart.getModel().getSeriesByIndex(0).getData();
    const outward=boards.get('outbound'),inward=boards.get('inbound');
    const a=data(outward),b=data(inward);
    globalThis.__dispatchCheck={
      outward:new WeakRef(outward),inward:new WeakRef(inward),peer:new WeakRef(b),
      seen:new WeakSet([a,b]),accepted:0,
      lanes:Array.from({length:5},(_,i)=>new WeakRef(a.getItemGraphicEl(i)))
    };
  });
}
export function subject(role){
  const boards=globalThis.lab.services().get('boards'),state=globalThis.__dispatchCheck;
  const opened=role==='opened';
  function examine(id){
    const outward=id==='outbound';
    const chart=boards.get(id);
    if(chart!==(outward?state.outward:state.inward).deref() || chart.isDisposed()
      || chart.getDom()!==document.getElementById(id))throw Error('dashboard identity');
    const series=chart.getModel().getSeriesByIndex(0),data=series.getData();
    if(series.id!=='shifts' || series.type!=='series.lines' || data.count()!==5 ||
      data.hostModel!==series || chart.getViewOfSeriesModel(series)._lineDraw._lineData!==data)
      throw Error('rendered shifts');
    for(let i=0;i<5;i++){
      const fast=outward && i<state.accepted+Number(opened);
      const lane=data.getItemGraphicEl(i);
      if((outward && lane!==state.lanes[i].deref()) || !lane.parent || lane.__zr!==chart.getZr() ||
         data.getRawDataItem(i).value!==(fast?15:30) || lane._period!==(fast?1500:3000) ||
         !lane._loop || !lane.childAt(1).animators.length)throw Error('lane state '+id+i);
    }
    return data;
  }
  const peer=examine('inbound'),current=examine('outbound');
  if(boards.size!==2 || peer!==state.peer.deref() || current===peer || current.constructor!==peer.constructor)
    throw Error('independent boards');
  if(!opened && state.active?.deref()===current)throw Error('preview still active');
  return opened?current:peer;
}
async function motion(page){
  assert.ok(await page.evaluate(async()=>{
    const positions=()=>Array.from(globalThis.lab.services().get('boards').values()).flatMap(chart=>{
      const data=chart.getModel().getSeriesByIndex(0).getData();
      return Array.from({length:5},(_,i)=>data.getItemGraphicEl(i).childAt(1).x);
    });
    const first=positions();
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    return positions().every((x,i)=>Number.isFinite(x)&&Math.abs(x-first[i])>0.1);
  }),'vehicles should move on every route');
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(({value,n})=>{
      const state=globalThis.__dispatchCheck;
      if(state.accepted!==n || state.seen.has(value))throw Error('preview reused');
      state.seen.add(value);
      state.active=new WeakRef(value);
    },{value:handle,n});
  }finally{await handle.dispose();}
  await motion(page);
}
export async function back(page,n){
  await ui.back(page,n);
  await page.evaluate(()=>{globalThis.__dispatchCheck.accepted++;});
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
  await motion(page);
}
