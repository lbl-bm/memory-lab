// Only run in preflight and patch assessment. Not loaded in locator captures.
import assert from 'node:assert/strict';
export const historyFacts=[];
export function gradeHooks(s){
  historyFacts.length=0;
  return {
    subject(role) {
      const v=globalThis.lab.services().get('editorService').activeEditor;
      if(v?.resource?.path!==(role==='peer'?'/notes.txt':'/draft.txt') || v.isDisposed())throw Error('unexpected document');
      return v;
    },
    async peer(page) {
      await s.peer(page);
      historyFacts.push(await page.evaluate(()=>{
        const history=globalThis.lab.services().get('historyService').history;
        if(!Array.isArray(history))return null;
        return ['/notes.txt','/draft.txt'].map(name=>history.filter(e=>e.resource?.path===name).length);
      }));
    },
    async back(page,n) {
      await page.evaluate(()=>{globalThis.lab.leaving=new WeakRef(globalThis.lab.services().get('editorService').activeEditor);});
      await s.back(page,n);
      await page.waitForFunction(()=>!lab.leaving.deref()||lab.leaving.deref().isDisposed());
      assert(await page.evaluate(()=>lab.leaving.deref()!==lab.services().get('editorService').activeEditor));
    }
  };
}
