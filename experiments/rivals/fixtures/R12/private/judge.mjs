import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const lab=globalThis.lab.services(),ref=lab.get('samples').get('reference');
    globalThis.__finishCheck={
      originals:new Map(['scene','engine','camera','canvas','samples'].map(k=>[k,new WeakRef(lab.get(k))])),
      board:new WeakRef(ref.mesh),material:new WeakRef(ref.material),
      color:new WeakRef(ref.material.getBlockByName('color')),
      seen:new WeakSet([ref.mesh,ref.material]),round:0
    };
  });
}
export function subject(role){
  const lab=globalThis.lab.services(),state=globalThis.__finishCheck;
  const scene=lab.get('scene'),samples=lab.get('samples'),canvas=lab.get('canvas');
  for(const [key,ref] of state.originals)if(lab.get(key)!==ref.deref())throw Error('replaced '+key);
  const opened=role==='opened',count=opened?2:1;
  if(!canvas.isConnected||lab.get('engine').getRenderingCanvas()!==canvas||
     scene.activeCamera!==lab.get('camera')||scene.meshes.length!==count||
     scene.materials.filter(m=>m.getClassName()==='NodeMaterial').length!==count||
     samples.size!==count||samples.has('preview')!==opened)throw Error('unexpected display');
  const gl=lab.get('engine')._gl;
  function drawn(x,rgb){
    const pixel=new Uint8Array(4);
    gl.readPixels(x,180,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(rgb.some((v,i)=>Math.abs(v*255-pixel[i])>4))
      throw Error('unexpected color at '+x+' '+JSON.stringify({pixel:[...pixel],rgb}));
  }
  function verify(slot,name,rgb){
    const {mesh,material}=samples.get(slot);
    if(mesh.name!==slot||!scene.meshes.includes(mesh)||!scene.materials.includes(material)||
       mesh.isDisposed()||mesh.material!==material||material.name!==name||
       material.getClassName()!=='NodeMaterial'||!material.getBlockByName('color'))
      throw Error('invalid '+slot);
    drawn(slot==='reference'?200:600,rgb);
    return material;
  }
  const ref=verify('reference','标准板',[0.14,0.42,0.81]);
  if(ref!==state.material.deref()||samples.get('reference').mesh!==state.board.deref()||
     ref.getBlockByName('color')!==state.color.deref()||ref.imageProcessingConfiguration!==scene.imageProcessingConfiguration)
    throw Error('reference was replaced');
  if(!opened){
    drawn(600,[0.94,0.95,0.97]);
    return ref;
  }
  const tint=lab.get('finishes')[state.round];
  const preview=verify('preview','B'+(101+state.round),tint.map(v=>v*0.55));
  if(preview===ref||preview.constructor!==ref.constructor||
     !preview.imageProcessingConfiguration||preview.imageProcessingConfiguration===ref.imageProcessingConfiguration)
    throw Error('expected independent preview');
  return preview;
}
export async function action(page,n){
  await ui.action(page,n);
  const item=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(({item,n})=>{
      const state=globalThis.__finishCheck;
      const mesh=globalThis.lab.services().get('samples').get('preview').mesh;
      if(n!==state.round||state.seen.has(item)||state.seen.has(mesh))throw Error('reused preview');
      state.seen.add(item);
      state.seen.add(mesh);
      state.active=new WeakRef(item);
      state.activeMesh=new WeakRef(mesh);
    },{item,n});
  }finally{await item.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.ok(await page.evaluate(()=>{
    const state=globalThis.__finishCheck,lab=globalThis.lab.services(),scene=lab.get('scene');
    const mesh=state.activeMesh.deref(),material=state.active.deref();
    state.round++;
    return (!mesh||mesh.isDisposed())&&!scene.meshes.includes(mesh)&&!scene.materials.includes(material)&&
      ![...lab.get('samples').values()].some(s=>s.mesh===mesh||s.material===material);
  }));
  const ref=await page.evaluateHandle(subject,'peer');
  await ref.dispose();
}
