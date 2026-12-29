import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const editor=globalThis.lab.services().get('editors').get('template');
    const model=editor.getModel(),uri=model.uri;
    globalThis.__dispatchCheck={
      editor:new WeakRef(editor),model:new WeakRef(model),uri:new WeakRef(uri),
      seen:new WeakSet([editor,model,uri])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),editors=services.get('editors');
  const api=services.get('monaco').editor,check=globalThis.__dispatchCheck;
  const opened=role==='opened',count=opened?2:1;
  if(editors.size!==count||api.getEditors().length!==count||api.getModels().length!==count||
    editors.has('draft')!==opened)throw Error('unexpected active documents');
  function verify(name){
    const editor=editors.get(name),model=editor.getModel();
    const draft=name==='draft',file=draft?'draft-'+check.number:'template';
    if(!api.getEditors().includes(editor)||!api.getModels().includes(model)||
      model.isDisposed()||!model.isAttachedToEditor()||!editor.getDomNode().isConnected||
      !document.getElementById(name).contains(editor.getDomNode())||
      model.uri.toString()!=='inmemory://dispatch/'+file+'.txt'||
      model.getLineContent(1)!==(draft?'parcel ready':'order placed')||
      model.getLineContent(2)!==(draft?'parcel sentx':'order shipped'))
      throw Error('unexpected active document');
    if((draft||!opened)&&document.querySelectorAll('#'+name+' .wordHighlightText').length!==2)
      throw Error('expected two rendered words');
    return model.uri;
  }
  const peer=verify('template');
  if(peer!==check.uri.deref()||editors.get('template')!==check.editor.deref()||
    check.editor.deref().getModel()!==check.model.deref())throw Error('replaced template');
  return opened?verify('draft'):peer;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{
    const editor=globalThis.lab.services().get('editors').get('draft'),model=editor.getModel();
    const check=globalThis.__dispatchCheck;
    check.number=n+1;
    for(const value of [editor,model,model.uri]){
      if(check.seen.has(value))throw Error('reused draft');
      check.seen.add(value);
    }
    check.lastModel=new WeakRef(model);
    check.lastNode=new WeakRef(editor.getDomNode());
  },n);
  const resource=await page.evaluateHandle(subject,'opened');
  await resource.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const check=globalThis.__dispatchCheck;
    const model=check.lastModel.deref();
    const services=globalThis.lab.services(),api=services.get('monaco').editor;
    return (!model||model.isDisposed())&&!check.lastNode.deref()?.isConnected&&
      api.getModels().length===1&&api.getModels()[0]===check.model.deref()&&
      api.getEditors().length===1&&api.getEditors()[0]===check.editor.deref()&&
      !services.get('editors').has('draft');
  }),true);
}
