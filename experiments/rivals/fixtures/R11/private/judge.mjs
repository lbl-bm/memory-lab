import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const engine=services.get('engine'),rates=services.get('rates'),routes=services.get('routes');
    const address={sheet:rates.getPlugin('formulas').sheetId,row:0,col:3};
    const vertex=engine._dependencyGraph.addressMapping.getCell(address);
    globalThis.__routeCheck={
      engine:new WeakRef(engine),rates:new WeakRef(rates),routes:new WeakRef(routes),
      resident:new WeakRef(vertex),seen:new WeakSet([vertex])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),check=globalThis.__routeCheck;
  const engine=services.get('engine'),rates=services.get('rates'),routes=services.get('routes');
  const tariff=rates.getPlugin('formulas'),plan=routes.getPlugin('formulas');
  if(engine!==check.engine.deref()||rates!==check.rates.deref()||routes!==check.routes.deref()||
    tariff.engine!==engine||plan.engine!==engine||tariff.sheetId===plan.sheetId||
    tariff.sheetId!==engine.getSheetId('Rates')||plan.sheetId!==engine.getSheetId(plan.sheetName))
    throw Error('grids or shared workbook changed');
  const graph=engine._dependencyGraph;
  const first={sheet:tariff.sheetId,row:0,col:3},last={sheet:plan.sheetId,row:2,col:3};
  const resident=graph.addressMapping.getCell(first),trip=graph.addressMapping.getCell(last);
  if(!resident||resident!==check.resident.deref()||!engine.getCellFormula(first)||
    engine.getCellValue(first)!==320||rates.getDataAtCell(0,3)!==320||
    routes.getDataAtCell(0,3)!==280||routes.getDataAtCell(1,3)!==270)
    throw Error('resident calculation changed');
  if(role==='peer'){
    if(trip||routes.countRows()!==2||engine.getCellFormula(last)!==undefined)
      throw Error('temporary trip still in active plan');
    return resident;
  }
  const miles=100+check.number,total=(miles*3+20)*3;
  if(!trip||trip===resident||routes.countRows()!==3||!engine.getCellFormula(last)||
    routes.getDataAtCell(2,0)!=='增派 '+check.number||routes.getDataAtCell(2,1)!==miles||
    engine.getCellValue(last)!==total||routes.getDataAtCell(2,3)!==total||
    routes.getSelectedLast()?.join()!=='2,3,2,3')
    throw Error('incorrect trip or charge');
  return trip;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(number=>{globalThis.__routeCheck.number=number;},n+1);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert.ok(await page.evaluate(trip=>{
      const check=globalThis.__routeCheck;
      if(check.seen.has(trip))return false;
      check.seen.add(trip);
      return true;
    },h));
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const h=await page.evaluateHandle(subject,'peer');
  await h.dispose();
}
