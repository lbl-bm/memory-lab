import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services(),zones=services.get('zones');
    const peer=zones.get('standard').children[0];
    globalThis.__warehouseCheck={
      original:new Map(['scene','camera','renderer','zones'].map(k=>[k,new WeakRef(services.get(k))])),
      stock:zones.get('stock').children.map(box=>new WeakRef(box)),
      peer:new WeakRef(peer),seen:new WeakSet([peer,...zones.get('stock').children]),sent:0
    };
  });
}
export function subject(role){
  const services=globalThis.lab.services(),state=globalThis.__warehouseCheck;
  const scene=services.get('scene'),renderer=services.get('renderer'),zones=services.get('zones');
  for(const [key,original] of state.original){
    if(services.get(key)!==original.deref())throw Error('replaced '+key);
  }
  const opened=role==='opened',canvas=document.querySelector('canvas');
  if(renderer.domElement!==canvas||!canvas.isConnected)throw Error('lost viewer');
  const gl=renderer.getContext();
  function rgb(x,y){
    const values=new Uint8Array(4);
    gl.readPixels(x,canvas.height-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,values);
    return values;
  }
  const empty=(x,y)=>rgb(x,y).every((v,i)=>v===[239,244,250,255][i]);
  for(const group of zones.values()){
    if(group.parent!==scene||!scene.children.includes(group))throw Error('missing section');
    for(const box of group.children){
      if(!box.isMesh||box.parent!==group||!box.visible)throw Error('invalid package');
    }
  }
  const standard=zones.get('standard'),stock=zones.get('stock'),inspection=zones.get('inspection');
  const peer=standard.children[0],current=inspection.children[0];
  const [r,g,b]=rgb(180,138);
  if(standard.children.length!==1||peer!==state.peer.deref()||!(b>g&&g>r)||peer.rotation.y>=0)
    throw Error('reference box');
  if(stock.children.length!==5-state.sent||inspection.children.length!==Number(opened))
    throw Error('incorrect inventory');
  for(let i=0;i<5;i++){
    const wanted=i>=state.sent;
    if(wanted===empty(120+120*i,300))throw Error('inventory drawing '+i);
    if(wanted&&stock.children[i-state.sent]!==state.stock[i].deref())throw Error('inventory identity');
  }
  if(opened){
    const [r,g,b]=rgb(540,138);
    if(!(g>r&&g>b)||current===peer||current.name!=='A'+(101+state.sent)||current.constructor!==peer.constructor)
      throw Error('inspection not verified');
    return current;
  }
  if(!empty(540,138)||state.active?.deref()?.parent)throw Error('inspection still in scene');
  return peer;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(({value,n})=>{
      const state=globalThis.__warehouseCheck;
      if(state.sent!==n||state.seen.has(value))throw Error('reused inspection');
      state.seen.add(value);
      state.active=new WeakRef(value);
    },{value:handle,n});
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  await page.evaluate(()=>{globalThis.__warehouseCheck.sent++;});
  const handle=await page.evaluateHandle(subject,'peer');
  await handle.dispose();
}
