// Only run in preflight and patch assessment. Not loaded in locator captures.
import assert from 'node:assert/strict';
export function gradeHooks(s){
  return {
    subject(role) {
      const v=globalThis.lab.services().get('editorService').activeEditor;
      if(v?.resource?.path!==(role==='peer'?'/notes.txt':'/draft.txt') || v.isDisposed())throw Error('unexpected document');
      return v;
    },
    async back(page,n) {
      await page.evaluate(()=>{globalThis.lab.leaving=new WeakRef(globalThis.lab.services().get('editorService').activeEditor);});
      await s.back(page,n);
      await page.waitForFunction(()=>!lab.leaving.deref()||lab.leaving.deref().isDisposed());
      assert(await page.evaluate(()=>lab.leaving.deref()!==lab.services().get('editorService').activeEditor));
    }
  };
}
