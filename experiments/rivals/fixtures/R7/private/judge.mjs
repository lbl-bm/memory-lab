import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const graph=globalThis.lab.services().get('sheet')._dependencyGraph;
    const primary=graph.addressMapping.getCell({sheet:0,col:3,row:0});
    const addr=primary.getAddress(graph.lazilyTransformingAstService);
    globalThis.__sheetCheck={main:new WeakRef(addr),seen:new WeakSet([addr])};
  });
}
export function subject(role){
  const sheet=globalThis.lab.services().get('sheet'),graph=sheet._dependencyGraph;
  const check=globalThis.__sheetCheck;
  function address(row){
    const pos={sheet:0,col:3,row};
    const vertex=graph.addressMapping.getCell(pos);
    if(!vertex)return;
    const cell=vertex.getAddress(graph.lazilyTransformingAstService);
    if(cell.sheet!==0||cell.col!==3||cell.row!==row)throw Error('address not active');
    return cell;
  }
  const base=address(0),quote=address(3);
  if(!base||base!==check.main.deref()||sheet.getCellValue(base)!==240)throw Error('resident cell changed');
  if(role==='peer'){
    if(quote||sheet.isThereSomethingToRedo())throw Error('unfinished quote');
    return base;
  }
  if(!quote||base===quote||sheet.getCellFormula(quote)!=='=D3+B4*C4'||sheet.getCellValue(quote)!==260+35*Number(document.querySelector('#quantity').value))
    throw Error('wrong quote');
  return quote;
}
export async function action(page,n){
  await ui.action(page,n);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert(await page.evaluate(address=>{
      const {seen}=globalThis.__sheetCheck;
      if(seen.has(address))return false;
      seen.add(address);
      return true;
    },h));
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const h=await page.evaluateHandle(subject,'peer');
  await h.dispose();
}
