import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const lab=globalThis.lab.services(),form=lab.get('form'),loads=lab.get('loads');
    const dispatcher=form.getQuestionByName('dispatcher');
    globalThis.__delivery={
      form:new WeakRef(form),loads:new WeakRef(loads),dispatcher:new WeakRef(dispatcher),
      seen:new WeakSet([dispatcher])
    };
  });
}
export function subject(role){
  const lab=globalThis.lab.services(),form=lab.get('form'),loads=lab.get('loads'),check=globalThis.__delivery;
  const dispatcher=form.getQuestionByName('dispatcher');
  if(form!==check.form.deref()||loads!==check.loads.deref()||dispatcher!==check.dispatcher.deref()||
    dispatcher.value!=='小安'||form.getQuestionByName('loads')!==loads)throw Error('wrong form or dispatcher');
  const rows=loads.visibleRows;
  if(rows.length!==2||loads.pageCount!==2||form.data.loads.length!==4)throw Error('wrong page size');
  const label=rows[0].getQuestionByColumnName('code');
  const cell=rows[0].getQuestionByColumnName('dock');
  if(role==='peer'){
    if(loads.pageIndex!==0||label.value!=='CY-101'||cell.value!=='一层前台'||
      rows.some(row=>row.cells.some(c=>c.question===check.active?.deref())))throw Error('wrong return page');
    return dispatcher;
  }
  if(loads.pageIndex!==1||label.value!=='CY-103'||!cell||cell===dispatcher||cell.getType()!=='text'||
    cell.value!==check.note||form.data.loads[2].dock!==cell.value)throw Error('wrong delivery field');
  return cell;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{globalThis.__delivery.note='卸货区 '+(n+1)+' 号台';},n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    assert(await page.evaluate(value=>{
      const check=globalThis.__delivery;
      if(check.seen.has(value))return false;
      check.seen.add(value);
      check.active=new WeakRef(value);
      return true;
    },handle));
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
