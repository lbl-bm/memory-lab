import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const editor=globalThis.lab.services().get('editor');
    const area=text=>Array.from(document.querySelectorAll('#formula .hover-row'))
      .find(row=>row.textContent.includes(text)).querySelector('.verbosity-actions-inner');
    const peer=area('计量单位'),summary=area('计费规则');
    globalThis.__pricingCheck={
      editor:new WeakRef(editor),model:new WeakRef(editor.getModel()),
      peer:new WeakRef(peer),seen:new WeakSet([peer,summary])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),check=globalThis.__pricingCheck;
  const api=services.get('monaco').editor,editor=services.get('editor'),model=editor.getModel();
  if(editor!==check.editor.deref()||model!==check.model.deref()||!model.isAttachedToEditor()||
    model.getValue()!=='weight * rate'||!editor.getDomNode().isConnected||
    api.getEditors().length!==1||api.getModels().length!==1)
    throw Error('replaced document or editor');
  const rows=[...editor.getDomNode().querySelectorAll('.hover-row')];
  const opened=role==='opened';
  function area(text,expanded){
    const row=rows.find(el=>el.textContent.includes(text));
    const actions=row?.querySelector('.verbosity-actions-inner');
    const enabled=expanded?'decrease':'increase',disabled=expanded?'increase':'decrease';
    if(!actions?.isConnected||!actions.querySelector('.codicon-hover-'+enabled+'-verbosity.enabled')||
      !actions.querySelector('.codicon-hover-'+disabled+'-verbosity.disabled'))
      throw Error('invalid field help or controls');
    return actions;
  }
  const peer=area('计量单位',false),pricing=area(opened?'运费 20 元':'按重量计费',opened);
  if(rows.length!==2||peer!==check.peer.deref()||pricing===peer)throw Error('invalid companion');
  return opened?pricing:peer;
}
export async function action(page,n){
  await ui.action(page,n);
  const active=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(area=>{
      const check=globalThis.__pricingCheck;
      if(check.seen.has(area))throw Error('reused expanded controls');
      check.seen.add(area);
      check.active=new WeakRef(area);
    },active);
  }finally{await active.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__pricingCheck;
    const collapsed=[...document.querySelectorAll('#formula .hover-row')]
      .find(row=>row.textContent.includes('按重量计费')).querySelector('.verbosity-actions-inner');
    if(check.active.deref()?.isConnected||!collapsed?.isConnected||check.seen.has(collapsed))return false;
    check.seen.add(collapsed);
    return true;
  }));
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
