import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const app=globalThis.lab.services().get('app');
    const sample=app.stage.children[0];
    globalThis.__labels={
      stage:new WeakRef(app.stage),sample:new WeakRef(sample),canvas:new WeakRef(app.canvas),
      renderer:new WeakRef(app.renderer),seen:new WeakSet([sample])
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),app=services.get('app'),stage=app.stage;
  const check=globalThis.__labels,opened=role==='opened';
  if(app.renderer!==check.renderer.deref()||app.canvas!==check.canvas.deref()||
     !app.canvas.isConnected||stage!==check.stage.deref()||stage.children.length!==(opened?2:1))
    throw Error('Unexpected canvas or scene');
  const [sample,draft]=stage.children;
  if(sample!==check.sample.deref()||!(sample instanceof (services.get('Text')))||
     sample.destroyed||sample.parent!==stage||sample.text!=='A · 100'||sample.tint!==0x204090)
    throw Error('Unexpected sample');
  if(!opened)return sample;
  const num=101+check.n,priority=check.n%2===1;
  const Type=services.get(priority?'HTMLText':'Text');
  const text=priority?'B · <b>'+num+'</b>':'B · '+num;
  if(!(draft instanceof Type)||draft.parent!==stage||draft.destroyed||draft.text!==text||
      draft.tint!==0x14702d||draft.x!==570||draft.y!==100||draft.width<=0)
    throw Error('Unexpected draft');
  return draft;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{
    const check=globalThis.__labels;
    const draft=globalThis.lab.services().get('stage').children[1];
    if(check.seen.has(draft))throw Error('Draft reused');
    check.seen.add(draft);
    check.draft=new WeakRef(draft);
    check.n=n;
  },n);
  const draft=await page.evaluateHandle(subject,'opened');
  await draft.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const draft=globalThis.__labels.draft.deref();
    const stage=globalThis.lab.services().get('stage');
    return !draft||(draft.destroyed&&!draft.parent&&!stage.children.includes(draft));
  }));
  const sample=await page.evaluateHandle(subject,'peer');
  await sample.dispose();
}
