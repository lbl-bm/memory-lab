import * as X6 from './dist/x6.js';

const byId=id=>document.getElementById(id);
byId('app').innerHTML=`
  <style>
    body{font:16px sans-serif;margin:24px;color:#182b44}
    .chart{width:780px;height:210px;border:1px solid #bbcbd8}
    .step{box-sizing:border-box;display:grid;place-items:center;height:100%;
      border:2px solid #397b79;border-radius:8px;background:#e5f6ee;font-size:16px}
    output{margin-left:20px}button{font:inherit;padding:5px 12px}
  </style>
  <h2>发货流程配置</h2>
  <section id="live"><h3>现行流程 <output></output></h3><div class="chart"></div></section>
  <h3>新仓草稿 <output id="summary"></output></h3>
  <button id="open">编辑草稿</button>
  <button id="extend" disabled>延长复核时限</button>
  <button id="close" disabled>保存并关闭</button>
  <section id="draft" hidden><p>已选工序<output></output></p><div class="chart"></div></section>`;

X6.Shape.HTML.register({
  shape:'review',width:176,height:56,effect:['data'],
  html(node){
    const card=document.createElement('div');
    card.className='step';
    card.textContent='复核 · '+node.getData().hours+' 小时';
    return card;
  }
});

function workflow(hours){
  const model=new X6.Model();
  model.fromJSON({nodes:[
    {id:'pick',shape:'rect',x:60,y:60,width:130,height:56,label:'拣货',data:{title:'拣货'}},
    {id:'check',shape:'review',x:290,y:60,data:{title:'复核',hours}},
    {id:'ship',shape:'rect',x:570,y:60,width:130,height:56,label:'出库',data:{title:'出库'}}
  ],edges:[
    {shape:'edge',source:'pick',target:'check'},
    {shape:'edge',source:'check',target:'ship'}
  ]});
  return model;
}

const flows=new Map([['live',workflow(2)],['draft',workflow(1)]]);
const editors=new Map();
const review=flows.get('draft').getCell('check');
function summarize(){
  byId('summary').textContent='复核限时 '+review.getData().hours+' 小时';
}
review.on('change:data',summarize);
summarize();

function display(id){
  const panel=byId(id);
  panel.hidden=false;
  panel.querySelector('output').textContent='未选择';
  const container=document.createElement('div');
  panel.querySelector('.chart').append(container);
  const graph=new X6.Graph({
    container,model:flows.get(id),width:780,height:210,grid:10,async:false
  });
  graph.on('node:click',({node})=>{
    panel.querySelector('output').textContent=node.getData().title;
    if(id==='draft')byId('extend').disabled=node.id!=='check';
  });
  editors.set(id,graph);
}
byId('open').onclick=()=>{
  display('draft');
  byId('open').disabled=true;
  byId('close').disabled=false;
};
byId('extend').onclick=()=>review.setData({hours:review.getData().hours+1});
byId('close').onclick=()=>{
  editors.get('draft').dispose(false);
  editors.delete('draft');
  byId('draft').querySelector('.chart').replaceChildren();
  byId('draft').hidden=true;
  byId('open').disabled=false;
  byId('extend').disabled=true;
  byId('close').disabled=true;
};
display('live');
globalThis.lab={services:()=>new Map(Object.entries({X6,flows,editors}))};
