const VTable=require('./dist/vtable.js');
const element=id=>document.getElementById(id);
element('app').innerHTML=`
  <style>.sheet{width:680px;height:220px}section{margin:20px 0}output{margin-left:24px}</style>
  <h2>班次产量核对</h2>
  <button id="open">查看下一班</button>
  <button id="close">关闭明细</button>
  <section id="current"><strong>本班</strong><output></output>　<span></span><div class="sheet"></div></section>
  <section id="detail" hidden><strong></strong><output></output>　<span></span><div class="sheet"></div></section>`;
const reports=new Map();
let serial=0;
function show(id,shift){
  const panel=element(id);
  panel.hidden=false;
  panel.querySelector('output').textContent='请选择工单';
  const first=panel.querySelector('span');
  first.textContent='从第 1 行开始';
  const table=new VTable.ListTable(panel.querySelector('.sheet'),{
    records:Array.from({length:96},(_,i)=>({
      code:shift+'-'+(101+i),line:'产线 '+(i%4+1),quantity:500+10*shift+i
    })),
    columns:[
      {field:'code',title:'工单',width:180},
      {field:'line',title:'产线',width:180},
      {field:'quantity',title:'产量',width:220}
    ],
    defaultRowHeight:40,defaultHeaderRowHeight:40
  });
  table.on('click_cell',event=>{
    if(event.row>0){
      const {code,quantity}=event.originData;
      panel.querySelector('output').textContent=code+' 共 '+quantity+' 件';
    }
  });
  table.on('scroll',event=>{
    first.textContent='从第 '+(1+Math.floor(event.scrollTop/40))+' 行开始';
  });
  reports.set(id,table);
}
function refresh(){
  const open=reports.has('detail');
  element('open').disabled=open;
  element('close').disabled=!open;
  element('detail').hidden=!open;
}
element('open').onclick=()=>{
  element('detail').querySelector('strong').textContent='班次 '+(++serial);
  show('detail',serial);
  refresh();
};
element('close').onclick=()=>{
  reports.get('detail').release();
  reports.delete('detail');
  refresh();
};
show('current',0);
refresh();
globalThis.lab={services:()=>new Map(Object.entries({VTable,reports}))};
