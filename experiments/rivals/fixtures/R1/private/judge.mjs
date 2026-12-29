import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const current=globalThis.lab.services().get('reports').get('current');
    globalThis.__reportCheck={
      peer:new WeakRef(current),canvas:new WeakRef(current.canvas),
      first:new WeakRef(current.getCellOriginRecord(0,1)),
      seen:new WeakSet([current,current.canvas])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),reports=services.get('reports');
  const VTable=services.get('VTable'),check=globalThis.__reportCheck;
  const opened=role==='opened';
  if(reports.size!==(opened?2:1)||reports.has('detail')!==opened)throw Error('invalid report list');
  function verify(id,shift){
    const table=reports.get(id),panel=document.getElementById(id);
    if(!(table instanceof VTable.ListTable)||table.isReleased||table.rowCount!==97||
      !table.canvas.isConnected||!panel.contains(table.canvas)||!panel.contains(table.getElement())||
      table.getCellOriginRecord(0,1).code!==shift+'-101'||
      table.getCellOriginRecord(2,4).quantity!==503+shift*10)
      throw Error('unexpected report or data');
    return table;
  }
  const current=verify('current',0);
  if(current!==check.peer.deref()||current.canvas!==check.canvas.deref()||
    current.getCellOriginRecord(0,1)!==check.first.deref()||current.scrollTop!==0)
    throw Error('resident report changed');
  if(!opened)return current;
  const detail=verify('detail',check.shift);
  const selected=detail.getSelectedCellInfos().flat();
  if(detail===current||detail.scrollTop!==120||selected.length!==1||
    selected[0].row!==4||selected[0].col!==2)
    throw Error('incorrect detail selection '+JSON.stringify({reused:detail===current,
      top:detail.scrollTop,cells:selected.map(cell=>[cell.row,cell.col])}));
  return detail;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(shift=>{
    const check=globalThis.__reportCheck;
    check.shift=shift;
    const detail=globalThis.lab.services().get('reports').get('detail');
    for(const value of [detail,detail.canvas]){
      if(check.seen.has(value))throw Error('reused detail view');
      check.seen.add(value);
    }
    check.active=new WeakRef(detail);
    check.area=new WeakRef(detail.canvas);
  },n+1);
  const detail=await page.evaluateHandle(subject,'opened');
  await detail.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__reportCheck,detail=check.active.deref();
    return !check.area.deref()?.isConnected&&(!detail||detail.isReleased)&&
      ![...globalThis.lab.services().get('reports').values()].includes(detail);
  }));
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
