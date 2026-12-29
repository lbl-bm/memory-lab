import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const master=services.get('plates').get('master');
    const live=[master,master.material,master.geometry,master.geometry._bufferGeometry,
      master.geometry._bufferGeometry.attributes.position,document.querySelector('canvas')];
    globalThis.__reliefCheck={
      stable:new Map(['renderer','camera','scene','plates'].map(k=>[k,new WeakRef(services.get(k))])),
      live:live.map(value=>new WeakRef(value)),seen:new WeakSet(live),done:0
    };
  });
}
export function subject(role){
  const state=globalThis.__reliefCheck,services=globalThis.lab.services();
  const renderer=services.get('renderer'),scene=services.get('scene');
  const plates=services.get('plates'),readings=services.get('readings');
  const opened=role==='opened',count=opened?3:1;
  for(const [name,ref] of state.stable){
    if(services.get(name)!==ref.deref())throw Error('replaced '+name);
  }
  const canvas=renderer.domElement,gl=renderer.getContext();
  if(!canvas.isConnected||gl.isContextLost()||plates.size!==count||
    scene.children.filter(m=>m.isMesh).length!==count||renderer.info.render.calls!==count||
    renderer.info.memory.geometries!==count)throw Error('incorrect active surfaces');
  function pixel(x){
    const data=new Uint8Array(4);
    gl.readPixels(x,149,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data;
  }
  function inspect(key,height){
    const mesh=plates.get(key);
    if(!mesh.isMesh||mesh.parent!==scene||!scene.children.includes(mesh)||!mesh.visible||
      !mesh.material.isMeshPhongMaterial||mesh.material.wireframe)throw Error('missing '+key);
    const scan=key==='scan',buffer=scan?mesh.geometry:mesh.geometry._bufferGeometry;
    const position=buffer.attributes.position;
    if(!buffer.isBufferGeometry||(!scan&&(!mesh.geometry.isGeometry||buffer.id===mesh.geometry.id))||
      !position.isBufferAttribute||position.itemSize!==3||position.count!==(scan?49*49:6*48*48))
      throw Error('incorrect surface data '+key);
    let peak=0;
    for(let i=0;i<position.count;i++)peak=Math.max(peak,position.getZ(i));
    if(peak!==2*height)throw Error('incorrect surface height '+key+' '+peak);
    return position;
  }
  const master=plates.get('master'),peer=inspect('master',8);
  const live=[master,master.material,master.geometry,master.geometry._bufferGeometry,peer,canvas];
  const [red,green,blue]=pixel(150);
  if(!live.every((value,i)=>value===state.live[i].deref())||!(blue>green&&green>red))
    throw Error('lost reference');
  if(!opened){
    if(![450,750].every(x=>pixel(x).every((v,i)=>v===[242,246,250,255][i]))||
      state.active?.some(ref=>ref.deref()?.parent)||plates.has('design')||plates.has('scan'))
      throw Error('old pair still present');
    return peer;
  }
  const height=10+state.done,design=inspect('design',height),scan=inspect('scan',height);
  const [r,g,b]=pixel(450),[sr,sg,sb]=pixel(750);
  if(design===scan||design===peer||!(r>g&&g>b&&sg>sr&&sg>sb)||
    readings.get('设计稿')!==height||readings.get('扫描样')!==height)
    throw Error('invalid comparison');
  return design;
}
export async function action(page,n){
  await ui.action(page,n);
  const handle=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(({value,n})=>{
      const state=globalThis.__reliefCheck,plates=globalThis.lab.services().get('plates');
      const pair=[plates.get('design'),plates.get('scan')];
      if(n!==state.done)throw Error('wrong review number');
      for(const object of [...pair,...pair.map(m=>m.geometry),value,value.array,
        pair[1].geometry.attributes.position]){
        if(state.seen.has(object))throw Error('reused sample');
        state.seen.add(object);
      }
      state.active=pair.map(mesh=>new WeakRef(mesh));
    },{value:handle,n});
  }finally{await handle.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  const handle=await page.evaluateHandle(subject,'peer');
  await handle.dispose();
  await page.evaluate(()=>{globalThis.__reliefCheck.done++;});
}
