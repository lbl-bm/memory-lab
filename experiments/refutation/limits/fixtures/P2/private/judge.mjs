import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const active=globalThis.lab.services().get('workspaces');
    const peer=active.get('resident').report;
    globalThis.__bookAudit={peer:new WeakRef(peer),seen:new WeakSet([peer])};
  });
}
export function subject(role){
  const services=globalThis.lab.services();
  const active=services.get('workspaces'),audit=globalThis.__bookAudit;
  const opened=role==='opened';
  const examine=kind=>{
    const {element,report}=active.get(kind);
    const trial=kind==='trial';
    if(report.kind!==kind||!report.mounted||element.hidden||
       element!==document.getElementById(kind)||element!==report.root||
       services.get('commands').panels.get(element)!==report||
       report.grid.sheet!==report||report.rows.length!==(trial?16:24)||
       report.rows[report.index].total!==(trial?598:816)||
       report.info.group.dimension!==(trial?'family':'depot')||
       report.info.group.urgent!==trial)throw Error('wrong report');
    const slots=services.get('pool').inUse.get(report);
    if(!slots||slots.length!==6||slots.some(slot=>!element.contains(slot.node)))
      throw Error('missing virtual rows');
    return report;
  };
  if(active.size!==(opened?2:1)||active.has('trial')!==opened)throw Error('unexpected active reports');
  const resident=examine('resident');
  if(resident!==audit.peer.deref())throw Error('resident changed');
  if(!opened)return resident;
  const trial=examine('trial');
  if(trial===resident||trial.constructor!==resident.constructor||trial.forecast===resident.forecast)
    throw Error('wrong trial');
  return trial;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(({report,n})=>{
      const audit=globalThis.__bookAudit;
      if(report.number!==n+1||audit.seen.has(report))throw Error('trial reused');
      audit.seen.add(report);
      audit.current=new WeakRef(report);
      const slots=globalThis.lab.services().get('pool').inUse.get(report);
      if(audit.rows&&!slots.every(slot=>audit.rows.has(slot.node)))throw Error('row reuse lost');
      audit.rows=new WeakSet(slots.map(slot=>slot.node));
    },{report:handle,n});
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(n=>{
    const services=globalThis.lab.services(),pool=services.get('pool');
    const audit=globalThis.__bookAudit;
    const entries=services.get('comparisons').entries;
    const current=audit.current.deref();
    return !current?.mounted&&entries.size===n+1&&
      [...entries.values()].every(entry=>entry.data.total===598&&entry.data.urgent)&&
      services.get('comparisons').jobs.size===0&&services.get('commands').panels.size===1&&
      pool.inUse.size===1&&pool.idle.length===6&&pool.idle.every(slot=>!slot.node.isConnected);
  },n),true);
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
