import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const boards=globalThis.lab.services().get('boards');
    const pair=id=>{
      const {graph,paper}=boards.get(id);
      return {graph:new WeakRef(graph),paper:new WeakRef(paper)};
    };
    const main=boards.get('main');
    globalThis.__routeCheck={
      main:pair('main'),branch:pair('branch'),
      peer:new WeakRef(main.graph.getCell('inspect')),
      mark:new WeakRef(main.paper.findViewByModel('inspect').el.querySelector('path')),
      seen:new WeakSet(main.graph.getCells())
    };
  });
}
export function subject(role){
  const lab=globalThis.lab.services(),boards=lab.get('boards'),joint=lab.get('joint');
  const state=globalThis.__routeCheck;
  if(boards.size!==2)throw Error('unexpected route count');
  function verify(id,loaded,label){
    const {graph,paper}=boards.get(id);
    if(graph!==state[id].graph.deref()||paper!==state[id].paper.deref()||paper.model!==graph||
      !paper.el.isConnected||!document.getElementById(id).contains(paper.el))
      throw Error('replaced board');
    if(!loaded){
      if(graph.getCells().length||paper.findViewByModel('inspect'))throw Error('route still open');
      return;
    }
    const cell=graph.getCell('inspect'),view=paper.findViewByModel(cell);
    const path=view.el.querySelector('path');
    if(graph.getCells().length!==5||graph.getElements().length!==3||graph.getLinks().length!==2||
      !(cell instanceof joint.shapes.basic.Rect)||cell.attr('text/text')!==label||
      cell.position().x!==272||cell.position().y!==40||view.model!==cell||
      !view.el.isConnected||!path?.isConnected||!paper.el.contains(path)||!path.getAttribute('stroke')||
      (id==='main'&&path!==state.mark.deref()))throw Error('invalid route '+id);
    return cell;
  }
  const peer=verify('main',true,'抽检');
  if(peer!==state.peer.deref())throw Error('main checkpoint changed');
  const cell=verify('branch',role==='opened','复检 '+state.order);
  if(role==='opened'&&(cell===peer||cell!==state.current.deref()))throw Error('wrong order');
  return role==='opened'?cell:peer;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(order=>{
    const check=globalThis.__routeCheck;
    const {graph,paper}=globalThis.lab.services().get('boards').get('branch');
    const cell=graph.getCell('inspect'),view=paper.findViewByModel(cell);
    for(const value of [...graph.getCells(),view,view.el]){
      if(check.seen.has(value))throw Error('reused branch content');
      check.seen.add(value);
    }
    check.order=order;
    check.current=new WeakRef(cell);
    check.svg=new WeakRef(view.el);
  },n+1);
  const cell=await page.evaluateHandle(subject,'opened');
  await cell.dispose();
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const check=globalThis.__routeCheck,cell=check.current.deref();
    const boards=globalThis.lab.services().get('boards');
    return !check.svg.deref()?.isConnected&&
      [...boards.values()].every(({graph})=>!graph.getCells().includes(cell));
  }));
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
