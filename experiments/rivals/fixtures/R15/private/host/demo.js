const joint=require('./dist/joint.js');
require('./dist/joint.css');
const element=id=>document.getElementById(id);
element('app').innerHTML=`
  <style>
    section{margin:16px 0} strong{display:inline-block;width:180px} output{margin-left:16px}
    .paper{margin-top:8px;border:1px solid #aabac7;background:#f6f9fb}
  </style>
  <h2>质检路线复核</h2>
  <p>拖动工序调整连线。点击工序标记检查点，再点一次取消标记。</p>
  <button id="open">查看下一张返工单</button>
  <button id="close">关闭返工单</button>
  <section id="main"><strong>主路线</strong><button>撤销移动</button><output></output><div class="paper"></div></section>
  <section id="branch" hidden><strong></strong><button>撤销移动</button><output></output><div class="paper"></div></section>`;

const boards=new Map();
function board(id){
  const panel=element(id),undo=panel.querySelector('button'),status=panel.querySelector('output');
  const graph=new joint.dia.Graph();
  const paper=new joint.dia.Paper({
    el:panel.querySelector('.paper'),model:graph,width:680,height:180,gridSize:10
  });
  const moves=[],marked=new Set();
  let start;
  function refresh(){
    undo.disabled=!moves.length;
    status.textContent=marked.size?
      '检查点 '+[...marked].map(key=>graph.getCell(key).attr('text/text')).join('、'):'尚未标记';
  }
  paper.on('cell:pointerdown',view=>{
    if(view.model.isElement())start=view.model.position();
  });
  paper.on('cell:pointerup',view=>{
    if(!start)return;
    const end=view.model.position();
    if(start.x!==end.x||start.y!==end.y)moves.push({id:view.model.id,x:start.x,y:start.y});
    start=null;
    refresh();
  });
  undo.onclick=()=>{
    const move=moves.pop();
    graph.getCell(move.id).position(move.x,move.y);
    refresh();
  };
  paper.on('cell:pointerclick',view=>{
    if(!view.model.isElement())return;
    const key=view.model.id;
    if(marked.has(key)){
      joint.highlighters.stroke.unhighlight(view,view.el,{padding:0});
      marked.delete(key);
    }else{
      joint.highlighters.stroke.highlight(view,view.el,{padding:0});
      marked.add(key);
    }
    refresh();
  });
  function load(cells){
    start=null;
    moves.length=0;
    marked.clear();
    graph.resetCells(cells);
    refresh();
  }
  boards.set(id,{graph,paper,load});
}
function route(order){
  const step=(id,x,label)=>new joint.shapes.basic.Rect({
    id,position:{x,y:40},size:{width:136,height:50},
    attrs:{rect:{fill:'#fff',stroke:'#356786',rx:6,ry:6},text:{text:label,fill:'#153b54','font-size':16}}
  });
  const link=(id,from,to)=>new joint.dia.Link({id,source:{id:from},target:{id:to}});
  return [
    step('receive',32,order?'返修':'收货'),
    step('inspect',272,order?'复检 '+order:'抽检'),
    step('ship',512,order?'归还':'入库'),
    link('incoming','receive','inspect'),link('outgoing','inspect','ship')
  ];
}
board('main');
board('branch');
boards.get('main').load(route(0));
let serial=0;
function show(open){
  element('branch').hidden=!open;
  element('open').disabled=open;
  element('close').disabled=!open;
  if(open)element('branch').querySelector('strong').textContent='返工单 '+(++serial);
  boards.get('branch').load(open?route(serial):[]);
}
element('open').onclick=()=>show(true);
element('close').onclick=()=>show(false);
show(false);
globalThis.lab={services:()=>new Map(Object.entries({joint,boards}))};
