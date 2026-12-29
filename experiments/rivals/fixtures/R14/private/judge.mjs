import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const lab=globalThis.lab.services(),models=lab.get('flows'),live=lab.get('editors').get('live');
    globalThis.__operations={
      live:new WeakRef(live),seen:new WeakSet([live]),n:-1,
      draft:new WeakRef(models.get('draft')),review:new WeakRef(models.get('draft').getCell('check')),
      current:new WeakRef(models.get('live'))
    };
  });
}
export function subject(role){
  const lab=globalThis.lab.services(),views=lab.get('editors'),models=lab.get('flows');
  const state=globalThis.__operations,live=views.get('live'),draft=models.get('draft');
  if(!live||live!==state.live.deref()||live.model!==state.current.deref()||
     live.model!==models.get('live')||live.model===draft||!live.container.isConnected||
     live.model.getCell('check').getData().hours!==2)throw Error('resident workflow changed');
  if(draft!==state.draft.deref()||draft.getCell('check')!==state.review.deref()||
     draft.getCell('check').getData().hours!==state.n+2||
     draft.getCell('ship').position().y!==(state.n%2?60:120))throw Error('workflow not saved');
  if(role==='peer'){
    if(views.size!==1||views.has('draft'))throw Error('editor still listed');
    return live;
  }
  const graph=views.get('draft');
  if(!(graph instanceof lab.get('X6').Graph)||views.size!==2||graph.model!==draft||
      !document.querySelector('#draft .chart').contains(graph.container))throw Error('wrong editor');
  return graph;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{globalThis.__operations.n=n;},n);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert(await page.evaluate(graph=>{
      const state=globalThis.__operations;
      if(state.seen.has(graph))return false;
      state.seen.add(graph);
      state.view=new WeakRef(graph.container);
      return true;
    },h));
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert(await page.evaluate(()=>!globalThis.__operations.view.deref()?.isConnected));
  const h=await page.evaluateHandle(subject,'peer');
  await h.dispose();
}
