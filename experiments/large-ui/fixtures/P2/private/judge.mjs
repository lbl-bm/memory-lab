import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const current=globalThis.lab.services().get('documents').get('current');
    globalThis.__templateCheck={
      peer:new WeakRef(current),session:new WeakRef(current.session),
      popup:new WeakRef(current.completer.popup),seen:new WeakSet([current])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services();
  const ace=services.get('ace'),docs=services.get('documents');
  const check=globalThis.__templateCheck,opened=role==='opened';
  function examine(id,expected){
    const editor=docs.get(id);
    if(!(editor instanceof ace.Editor)||editor.getValue()!==expected||
       !editor.container.isConnected||!document.getElementById(id).contains(editor.container)||
       editor.container.env.editor!==editor||editor.renderer.container!==editor.container||
       !(editor.session instanceof ace.EditSession)||editor.renderer.session!==editor.session)
      throw Error('invalid editor or model');
    return editor;
  }
  if(docs.size!==(opened?2:1)||docs.has('draft')!==opened)throw Error('editor count');
  const current=examine('current','dispatch deadline\n');
  if(current!==check.peer.deref()||current.session!==check.session.deref()||
     current.completer.popup!==check.popup.deref()||!current.completer.popup.container.isConnected)
    throw Error('current template changed');
  if(!opened)return current;
  const draft=examine('draft','warehouse wholesale\nwarehouse');
  if(current===draft||current.session===draft.session||current.renderer===draft.renderer)
    throw Error('templates share state');
  return draft;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(editor=>{
      const check=globalThis.__templateCheck;
      if(check.seen.has(editor))throw Error('reused draft');
      check.seen.add(editor);
      check.active=new WeakRef(editor);
      check.area=new WeakRef(editor.container);
    },handle);
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__templateCheck;
    const active=check.active.deref(),area=check.area.deref();
    return !area?.isConnected&&![...globalThis.lab.services().get('documents').values()].includes(active);
  }));
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
