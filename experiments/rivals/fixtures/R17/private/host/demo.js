const THREE=require('./three.js');
const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    main{width:900px;margin:32px auto;font:16px system-ui;color:#223651}
    nav,header,footer{display:flex;align-items:center;gap:12px;margin:18px 0}
    header{gap:0}header>*{flex:1;text-align:center}button{font:inherit;padding:6px 14px}
    canvas{display:block;cursor:crosshair}#job,#delta{margin-left:auto}
  </style>
  <h2>浮雕打样复核</h2>
  <p>点击样板测量高度。对照实物扫描结果修改设计稿，再次测量两块样板后完成复核。</p>
  <nav>
    <button id="open">下一组</button>
    <button id="raise" disabled>设计稿增高 1 mm</button>
    <button id="grid">显示网格</button>
    <button id="finish" disabled>完成复核</button>
    <output id="job">待复核</output>
  </nav>
  <header><span>参考样</span><span>设计稿</span><span>扫描样</span></header>
  <section></section>
  <footer><output id="point">请测量</output><output id="delta"></output></footer>`;

const scene=new THREE.Scene();
const camera=new THREE.OrthographicCamera(-450,450,150,-150,1,900);
camera.position.z=450;
const renderer=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
renderer.setClearColor(0xf2f6fa);
renderer.setSize(900,300);
const canvas=renderer.domElement;
document.querySelector('section').appendChild(canvas);
const lamp=new THREE.DirectionalLight(0xffffff,.9);
lamp.position.set(-4,6,4);
scene.add(lamp,new THREE.AmbientLight(0xffffff,.44));
const raycaster=new THREE.Raycaster();
const plates=new Map(),readings=new Map();
let serial=0,grid=false;

function relief(x,y,mm){
  const t=Math.min(1,Math.max(0,(Math.hypot(x,y)-24)/60));
  return mm*(1+Math.cos(Math.PI*t));
}
function shape(geometry,mm){
  for(const point of geometry.vertices)point.z=relief(point.x,point.y,mm);
  geometry.computeFaceNormals();
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.verticesNeedUpdate=geometry.normalsNeedUpdate=true;
}
function mount(id,name,x,geometry,color){
  const material=new THREE.MeshPhongMaterial({color,wireframe:grid});
  const plate=new THREE.Mesh(geometry,material);
  plate.name=name;
  plate.position.x=x;
  scene.add(plate);
  plates.set(id,plate);
}
function model(id,name,x,mm,color){
  const geometry=new THREE.PlaneGeometry(240,240,48,48);
  shape(geometry,mm);
  mount(id,name,x,geometry,color);
}
function scan(mm){
  const geometry=new THREE.PlaneBufferGeometry(240,240,48,48);
  const points=geometry.getAttribute('position');
  for(let i=0;i<points.count;i++)points.setZ(i,relief(points.getX(i),points.getY(i),mm));
  geometry.computeVertexNormals();
  mount('scan','扫描样',300,geometry,0x249475);
}
function draw(){
  const active=plates.has('design');
  const delta=readings.get('扫描样')-readings.get('设计稿');
  el('open').disabled=active;
  el('raise').disabled=!(delta>0);
  el('finish').disabled=delta!==0;
  el('delta').textContent=Number.isFinite(delta)?'高度差 '+delta+' mm':'';
  el('job').textContent=active?'打样单 '+(700+serial):'待复核';
  el('grid').textContent=grid?'隐藏网格':'显示网格';
  renderer.render(scene,camera);
}
function reset(){
  readings.clear();
  el('point').textContent='请测量';
  draw();
}
el('open').onclick=()=>{
  serial++;
  model('design','设计稿',0,8+serial,0xd67a21);
  scan(9+serial);
  reset();
};
canvas.onclick=event=>{
  const point=new THREE.Vector2(event.offsetX/450-1,1-event.offsetY/150);
  raycaster.setFromCamera(point,camera);
  const [hit]=raycaster.intersectObjects([...plates.values()]);
  if(!hit)return;
  const mm=Math.round(hit.point.z/2);
  readings.set(hit.object.name,mm);
  el('point').textContent=hit.object.name+' '+mm+' mm';
  draw();
};
el('raise').onclick=()=>{
  const geometry=plates.get('design').geometry;
  shape(geometry,Math.max(...geometry.vertices.map(p=>p.z))/2+1);
  reset();
};
el('grid').onclick=()=>{
  grid=!grid;
  for(const plate of plates.values())plate.material.wireframe=grid;
  draw();
};
el('finish').onclick=()=>{
  for(const name of ['design','scan']){
    const plate=plates.get(name);
    scene.remove(plate);
    plate.geometry.dispose();
    plate.material.dispose();
    plates.delete(name);
  }
  reset();
};
model('master','参考样',-300,8,0x276799);
draw();
globalThis.lab={services:()=>new Map(Object.entries({THREE,scene,camera,renderer,raycaster,plates,readings}))};
