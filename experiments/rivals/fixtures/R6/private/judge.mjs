import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const main=globalThis.lab.services().get('editors').get('shipping');
    globalThis.__articles={main:new WeakRef(main),body:new WeakRef(main.getBody()),
      seen:new WeakSet([main,main.getBody()])};
  });
}
export function subject(role){
  const services=globalThis.lab.services(),editors=services.get('editors'),api=services.get('tinymce');
  const state=globalThis.__articles,opened=role==='opened';
  if(editors.size!==(opened?2:1)||api.get().length!==editors.size||editors.has('returns')!==opened)
    throw Error('unexpected editor count');
  function check(name){
    const editor=editors.get(name),id=name+'-body';
    if(editor!==api.get(id)||!editor.initialized||editor.removed||editor.destroyed||
      editor.getBody()!==document.getElementById(id)||!editor.getBody().isConnected||
      !editor.plugins.autosave||!editor.undoManager)throw Error('invalid active editor');
    return editor;
  }
  const peer=check('shipping');
  if(peer!==state.main.deref()||peer.getBody()!==state.body.deref()||
    peer.getContent({format:'text'})!=='Shipping')throw Error('changed shipping editor');
  if(!opened)return peer;
  const editor=check('returns');
  const draft=localStorage.getItem('tinymce-autosave-/-returns-body-draft');
  const copy=new DOMParser().parseFromString(draft,'text/html');
  if(!editor.plugins.autosave.hasDraft()||copy.querySelector('strong')?.textContent!=='Returns '+state.version||
    editor.getContent({format:'text'})!=='Returns '+state.version)throw Error('incorrect backup');
  return editor;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(version=>{
    const editor=globalThis.lab.services().get('editors').get('returns'),state=globalThis.__articles;
    for(const object of [editor,editor.getBody()]){
      if(state.seen.has(object))throw Error('reused temporary editor or body');
      state.seen.add(object);
    }
    state.version=version;
    state.last=new WeakRef(editor);
    state.lastBody=new WeakRef(editor.getBody());
  },n+1);
  const h=await page.evaluateHandle(subject,'opened');
  await h.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const services=globalThis.lab.services(),editors=services.get('editors'),api=services.get('tinymce');
    const state=globalThis.__articles,editor=state.last.deref();
    return (!editor||editor.removed&&editor.destroyed)&&!state.lastBody.deref()?.isConnected&&
      !editors.has('returns')&&editors.size===1&&!api.get('returns-body')&&
      api.get().length===1&&api.get()[0]===state.main.deref();
  }),true);
}
export async function peer(page){
  await ui.peer(page);
  assert.equal(await page.evaluate(()=>{
    const editor=globalThis.__articles.main.deref();
    return editor.plugins.autosave.hasDraft()&&editor.getContent({format:'text'})==='Shipping';
  }),true);
}
