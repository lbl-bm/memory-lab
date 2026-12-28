import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const layer=globalThis.lab.services().get('workflows').get('current').getLayerView('cells');
    globalThis.__workflowCheck={peer:new WeakRef(layer),seen:new WeakSet([layer])};
  });
}
export function subject(role){
  const services=globalThis.lab.services();
  const joint=services.get('joint'),workflows=services.get('workflows');
  const check=globalThis.__workflowCheck,opened=role==='opened';
  function examine(name){
    const paper=workflows.get(name),trial=name==='trial';
    const layer=paper.getLayerView('cells'),graph=paper.model;
    if(!(paper instanceof joint.dia.Paper)||!(layer instanceof joint.dia.PaperLayer)||
      layer!==paper._layers.cells||layer.options.name!=='cells'||paper.cells!==layer.el||
      !layer.el.isConnected||!paper.svg.contains(layer.el)||!document.getElementById(name).contains(paper.el)||
      graph.getCells().length!==5||graph.getCell('review').position().y!==(trial?124:24))
      throw Error('unexpected workflow');
    for(const id of ['apply','review','send','first','second']){
      const model=graph.getCell(id),view=paper.findViewByModel(model);
      if(view.model!==model||view.paper!==paper||view.el.parentNode!==layer.el)
        throw Error('workflow content mismatch');
    }
    return layer;
  }
  if(workflows.size!==(opened?2:1)||workflows.has('trial')!==opened)
    throw Error('unexpected editor count');
  const current=examine('current');
  if(current!==check.peer.deref())throw Error('current workflow replaced');
  if(!opened)return current;
  const trial=examine('trial');
  if(trial===current||trial.constructor!==current.constructor||
    workflows.get('current').model===workflows.get('trial').model)
    throw Error('workflows share content');
  return trial;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(layer=>{
      const check=globalThis.__workflowCheck;
      if(check.seen.has(layer))throw Error('reused trial');
      check.seen.add(layer);
      check.active=new WeakRef(layer);
    },handle);
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const layer=globalThis.__workflowCheck.active.deref();
    return !layer||!layer.el.isConnected;
  }),true);
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
