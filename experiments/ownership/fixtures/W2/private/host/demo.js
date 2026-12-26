const {fabric}=require('./fabric.js');
document.querySelector('#app').innerHTML=`
  <h2>音乐节海报</h2>
  <button id="add">添加场次</button>
  <button id="color">切换文字颜色</button>
  <button id="remove">删除场次</button>
  <output></output>
  <canvas id="poster" width="660" height="300"></canvas>`;
const poster=new fabric.Canvas('poster',{backgroundColor:'#f7f0df'});
const ink='#213a57',accent='#b63c25';
function lettering(text,top){
  return new fabric.IText(text,{fontFamily:'Arial',fontSize:36,left:80,top,fill:ink});
}
poster.add(new fabric.Rect({left:38,top:40,width:12,height:210,fill:ink,selectable:false}));
poster.add(lettering('RIVER FEST',62));
const button=id=>document.getElementById(id);
function refresh(){
  const current=poster.getActiveObject();
  button('add').disabled=poster.size()>2;
  button('color').disabled=!current;
  button('remove').disabled=!current||current!==poster.item(2);
  document.querySelector('output').textContent=current?current.text+' · '+(current.fill===ink?'蓝':'红'):'未选择';
}
poster.on('object:selected',refresh);
poster.on('selection:cleared',refresh);
let serial=0;
button('add').onclick=()=>{
  poster.add(lettering('STAGE '+(++serial),170));
  refresh();
};
button('color').onclick=()=>{
  const current=poster.getActiveObject();
  current.set('fill',current.fill===ink?accent:ink);
  poster.renderAll();
  refresh();
};
button('remove').onclick=()=>{
  poster.remove(poster.getActiveObject());
  refresh();
};
refresh();
globalThis.lab={services:()=>new Map([['poster',poster]])};
