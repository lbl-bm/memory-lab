const THREE=require('./three.js');
const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    main{width:720px;margin:28px auto;font:16px system-ui;color:#203756}
    header,footer{display:flex;align-items:center;gap:16px;margin:12px 0}
    header>*{flex:1;text-align:center}canvas{display:block;cursor:pointer}
    button{padding:7px 16px;font:inherit}#stock{margin-left:auto}
  </style>
  <h2>出库复核</h2>
  <p>下排是待出库货箱。依次打开复核，点击右上方的橙色样品核对箱号，变绿后确认出库。</p>
  <header><span>标准箱 · <output id="side">正面</output></span><output id="check">等待复核</output></header>
  <section></section>
  <footer>
    <button id="open">打开复核</button>
    <button id="send" disabled>确认出库</button>
    <output id="stock"></output>
  </footer>
  <p>点击标准箱可切换视角，点击下排货箱可查询箱号。</p>
  <output id="detail"></output>`;
const scene=new THREE.Scene();
const camera=new THREE.OrthographicCamera(-360,360,190,-190,1,1200);
camera.position.z=600;
const renderer=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
renderer.setSize(720,380);
renderer.setClearColor(0xeff4fa);
const canvas=renderer.domElement;
document.querySelector('section').appendChild(canvas);
const raycaster=new THREE.Raycaster();
const zones=new Map();
for(const name of ['standard','stock','inspection']){
  const group=new THREE.Group();
  group.name=name;
  zones.set(name,group);
  scene.add(group);
}
const standard=zones.get('standard'),stock=zones.get('stock'),inspection=zones.get('inspection');
function addBox(group,code,x,y,width,color){
  const geometry=new THREE.BoxBufferGeometry(width,width*0.75,width*0.8);
  const material=new THREE.MeshLambertMaterial({color});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=code;
  mesh.position.set(x,y,0);
  mesh.rotation.set(0.35,-0.45,0);
  group.add(mesh);
}
scene.add(new THREE.AmbientLight(0xffffff,0.48));
const lamp=new THREE.DirectionalLight(0xffffff,0.86);
lamp.position.set(-2,5,6);
scene.add(lamp);
addBox(standard,'标准箱',-180,52,125,0x236dbb);
for(let i=0;i<5;i++)addBox(stock,'A'+(101+i),120*i-240,-110,56,0x547585);
function draw(){
  el('stock').textContent='待出库 '+stock.children.length+' 箱';
  el('open').disabled=!!inspection.children.length||!stock.children.length;
  renderer.render(scene,camera);
}
el('open').onclick=()=>{
  const code=stock.children[0].name;
  addBox(inspection,code,180,52,125,0xe98421);
  el('check').textContent='待核对 '+code;
  draw();
};
canvas.onclick=event=>{
  const point=new THREE.Vector2(2*event.offsetX/canvas.width-1,1-2*event.offsetY/canvas.height);
  raycaster.setFromCamera(point,camera);
  const [hit]=raycaster.intersectObjects(scene.children,true);
  if(!hit)return;
  const mesh=hit.object;
  if(mesh.parent===standard){
    mesh.rotation.y=-mesh.rotation.y;
    el('side').textContent=mesh.rotation.y>0?'侧面':'正面';
  }else if(mesh.parent===inspection){
    mesh.material.color.setHex(0x19845a);
    el('check').textContent='已核对 '+mesh.name;
    el('send').disabled=false;
  }else{
    el('detail').textContent='货箱 '+mesh.name;
  }
  draw();
};
el('send').onclick=()=>{
  for(const group of [inspection,stock]){
    const box=group.children[0];
    group.remove(box);
    box.geometry.dispose();
    box.material.dispose();
  }
  el('send').disabled=true;
  el('check').textContent='等待复核';
  el('detail').textContent='';
  draw();
};
draw();
globalThis.lab={services:()=>new Map(Object.entries({THREE,scene,camera,renderer,raycaster,zones}))};
