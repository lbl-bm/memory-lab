import { Engine } from './core/Engines/engine.js';
import { Scene } from './core/scene.js';
import { FreeCamera } from './core/Cameras/freeCamera.js';
import { Camera } from './core/Cameras/camera.js';
import { Vector3 } from './core/Maths/math.vector.js';
import { Color4 } from './core/Maths/math.color.js';
import { CreateBox } from './core/Meshes/Builders/boxBuilder.js';
import { NodeMaterial } from './core/Materials/Node/nodeMaterial.js';
import './core/Materials/standardMaterial.js';
import './core/Culling/ray.js';
import './core/Shaders/ShadersInclude/helperFunctions.js';

const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    main { width:800px; margin:32px auto; font:16px system-ui; color:#213c57 }
    header { display:flex; align-items:center; gap:14px }
    h2 { margin-right:auto }
    button { padding:8px 16px; font:inherit }
    canvas { cursor:pointer; display:block }
    footer { display:flex; padding:12px 0 }
    output { width:50%; text-align:center }
  </style>
  <header><h2>柜门饰面选样</h2>
    <button id="open" disabled>预览下一款</button>
    <button id="close" disabled>关闭预览</button>
  </header>
  <canvas width="800" height="360" id="view"></canvas>
  <footer><output id="reference"></output><output id="preview">未选样</output></footer>
  <p>左侧为标准板，右侧为待选样板。点击板面切换深浅款。</p>`;

const canvas=el('view');
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true});
const scene=new Scene(engine);
scene.clearColor=new Color4(0.94,0.95,0.97,1);
const camera=new FreeCamera('front',new Vector3(0,0,-8),scene);
camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
camera.orthoLeft=-4;
camera.orthoRight=4;
camera.orthoTop=1.8;
camera.orthoBottom=-1.8;
const samples=new Map();
const finishes=[[0.8,0.26,0.12],[0.12,0.65,0.33],[0.73,0.49,0.15],[0.64,0.21,0.42],[0.2,0.5,0.39]];
let next=0;
function shade(sample,dark){
  sample.dark=dark;
  const rgb=sample.tint.map(x=>dark?x*0.55:x);
  sample.material.getBlockByName('color').value=new Color4(...rgb,1);
  el(sample.mesh.name).textContent=sample.material.name+' · '+(dark?'深色':'浅色');
}
async function show(slot,material,tint){
  const mesh=CreateBox(slot,{width:2.25,height:2.8,depth:0.25},scene);
  mesh.position.x=slot==='reference'?-2:2;
  mesh.rotation.set(0.12,-0.42,0);
  mesh.material=material;
  const sample={mesh,material,tint};
  samples.set(slot,sample);
  shade(sample,false);
  await scene.whenReadyAsync();
  scene.render();
}
const standard=NodeMaterial.CreateDefault('标准板',scene);
const design=JSON.stringify(standard.serialize());
show('reference',standard,[0.14,0.42,0.81]).then(()=>{el('open').disabled=false;});
el('open').onclick=async()=>{
  el('open').disabled=true;
  const name='B'+(101+next);
  const material=new NodeMaterial(name,scene);
  material.parseSerializedObject({...JSON.parse(design),name});
  material.build();
  await show('preview',material,finishes[next++%finishes.length]);
  el('close').disabled=false;
};
canvas.onclick=event=>{
  const hit=scene.pick(event.offsetX,event.offsetY);
  if(!hit.hit)return;
  const sample=samples.get(hit.pickedMesh.name);
  shade(sample,!sample.dark);
  scene.render();
};
el('close').onclick=()=>{
  samples.get('preview').mesh.dispose(false,true);
  samples.delete('preview');
  el('preview').textContent='未选样';
  el('close').disabled=true;
  el('open').disabled=false;
  scene.render();
};
globalThis.lab={services:()=>new Map(Object.entries({scene,engine,camera,samples,finishes,canvas}))};
