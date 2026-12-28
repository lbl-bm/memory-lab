const joint=require('./joint.js');
require('./joint.css');
document.querySelector('#app').innerHTML=`
  <h2>补货流程排版</h2>
  <p>点击复核节点切换上下位置，再次点击复原。</p>
  <button id="try">新建试排</button>
  <button id="cancel">放弃试排</button>
  <section id="current"><h3>现行流程</h3></section>
  <section id="trial" hidden><h3></h3></section>`;
const el=id=>document.getElementById(id);
const workflows=new Map();
let serial=0;
function arrange(view){
  const step=view.model;
  if(step.id==='review')step.position(246,step.position().y===24?124:24);
}
function draw(id,color){
  const panel=el(id);
  panel.hidden=false;
  const graph=new joint.dia.Graph({}, {cellNamespace:joint.shapes});
  const paper=new joint.dia.Paper({
    el:panel.appendChild(document.createElement('div')),
    model:graph,width:620,height:196,gridSize:10,drawGrid:true,
    cellViewNamespace:joint.shapes,interactive:false
  });
  const step=(name,text,x,y)=>new joint.shapes.standard.Rectangle({
    id:name,position:{x,y},size:{width:128,height:48},
    attrs:{body:{stroke:color,rx:8,ry:8},label:{text,fill:color,fontSize:17}}
  });
  const arrow=(name,from,to)=>new joint.shapes.standard.Link({
    id:name,source:{id:from},target:{id:to},attrs:{line:{stroke:color}}
  });
  graph.addCells([
    step('apply','申请',34,74),step('review','复核',246,24),step('send','出库',458,74),
    arrow('first','apply','review'),arrow('second','review','send')
  ]);
  paper.on('element:pointerclick',arrange);
  workflows.set(id,paper);
}
function refresh(){
  const open=workflows.has('trial');
  el('try').disabled=open;
  el('cancel').disabled=!open;
  el('trial').hidden=!open;
}
el('try').onclick=()=>{
  el('trial').querySelector('h3').textContent='试排 '+(++serial);
  draw('trial','#aa4924');
  refresh();
};
el('cancel').onclick=()=>{
  workflows.get('trial').remove();
  workflows.delete('trial');
  refresh();
};
draw('current','#125b75');
refresh();
globalThis.lab={services:()=>new Map(Object.entries({workflows,joint}))};
