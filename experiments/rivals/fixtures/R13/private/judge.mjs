import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const tree=globalThis.lab.services().get('tree');
    const local=tree.getNode('local');
    const main=local.__v_raw??local;
    globalThis.__crew={main:new WeakRef(main),tree:new WeakRef(tree),seen:new WeakSet([main])};
  });
}
export function subject(role){
  const lab=globalThis.lab.services(),tree=lab.get('tree'),check=globalThis.__crew;
  const raw=node=>node?.__v_raw??node;
  const local=raw(tree.getNode('local'));
  if(!local||local!==check.main.deref()||tree!==check.tree.deref()||local.label!=='值班组')throw Error('resident team changed');
  const n=check.n;
  if(role==='peer'){
    if(lab.get('teams').length!==2||tree.getNode('s'+n))throw Error('support still active');
    return local;
  }
  const support=raw(tree.getNode('s'+n));
  if(!support||support===local||support.label!=='支援 '+n||lab.get('teams').length!==3||
     raw(support.data)!==raw(lab.get('teams')[2])||tree.getNode('s'+(n-1)))throw Error('wrong team');
  return support;
}
export async function action(page,n){
  await ui.action(page,n);
  await page.evaluate(n=>{globalThis.__crew.n=n;},2*n+2);
  const h=await page.evaluateHandle(subject,'opened');
  try{
    assert(await page.evaluate(v=>{
      const check=globalThis.__crew;
      if(check.seen.has(v))return false;
      check.seen.add(v);
      return true;
    },h));
  }finally{await h.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const h=await page.evaluateHandle(subject,'peer');
  await h.dispose();
}
