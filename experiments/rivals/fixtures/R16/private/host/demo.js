const {Bokeh}=require('./build/js/bokeh.js');
require('./build/css/bokeh.css');
const element=id=>document.getElementById(id);
element('app').innerHTML=`
  <style>
    body{font:16px system-ui;color:#193447;margin:24px}button,select,input{font:inherit;padding:4px 10px}
    h2,h3{margin:12px 0}section{width:750px}output{margin-right:20px}button[aria-current=true]{color:#00645d}
    .labels{display:flex;width:700px;margin:0 10px 18px}.labels span{flex:1;text-align:center}
    .bk-root{height:220px}#reading{width:72px}ol{padding-left:22px}li{margin:8px 0}
  </style>
  <h2>冷库交班台</h2>
  <nav>
    <button data-tab="overview">批次总览</button>
    <button data-tab="review" disabled>测点复核</button>
    <button data-tab="handover">交接单</button>
  </nav>
  <section id="overview">
    <h3>入库温度（°C）</h3>
    <div class="bk-root"></div><div class="labels"></div>
    <output>点选批次</output><button id="open" disabled>开始复核</button>
  </section>
  <section id="review" hidden>
    <h3></h3><div class="bk-root"></div><div class="labels"></div>
    <output></output><label>复测值 <input type="number" id="reading" required min="1" max="9"> °C</label>
    <button id="apply">更正</button><button id="undo">撤销</button>
  </section>
  <section id="handover" hidden>
    <h3>待交接</h3><output id="pending"></output>
    <select id="team"><option>甲班</option><option>乙班</option></select>
    <button id="accept" disabled>确认交接</button>
    <h3>本班记录</h3><ol id="ledger"></ol>
  </section>`;

function documentType(){
  try{return Bokeh.require('document').Document;}
  catch{return Bokeh.require('document/document').Document;}
}
const ShiftDocument=documentType(),shift=new ShiftDocument();
const destinations={},charts=new Map(),ledger=[];
const [Plot,Range1d,ColumnDataSource,Line,Circle,TapTool]=
  ['Plot','Range1d','ColumnDataSource','Line','Circle','TapTool'].map(name=>Bokeh.Models(name));
Bokeh.embed.add_document_standalone(shift,element('app'),destinations);
function chart(id,labels,values,pick){
  const panel=element(id);
  panel.querySelector('.labels').replaceChildren(...labels.map(text=>{
    const span=document.createElement('span');
    span.textContent=text;
    return span;
  }));
  const source=new ColumnDataSource({data:{x:values.map((_,i)=>i+0.5),y:values}});
  const plot=new Plot({
    x_range:new Range1d({start:0,end:labels.length}),y_range:new Range1d({start:0,end:10}),
    plot_width:720,plot_height:220,min_border:10,title:null,toolbar_location:null
  });
  const xy={x:{field:'x'},y:{field:'y'}};
  plot.add_glyph(new Line({...xy,line_width:2,line_color:'#70a7b0'}),source);
  const points=plot.add_glyph(new Circle({...xy,size:22,fill_color:'#08796f',line_color:'white'}),source);
  plot.add_tools(new TapTool({renderers:[points],callback:()=>pick(source.selected.indices[0])}));
  destinations[plot.id]=panel.querySelector('.bk-root');
  shift.add_root(plot);
  charts.set(id,{plot,source});
}
function change(id,index,value){
  const {source}=charts.get(id),y=source.data.y.slice();
  y[index]=value;
  source.data={x:source.data.x,y};
}
function show(id){
  for(const panel of document.querySelectorAll('section'))panel.hidden=panel.id!==id;
  for(const tab of document.querySelectorAll('nav button')){
    tab.disabled=tab.dataset.tab==='review'&&!draft;
    tab.setAttribute('aria-current',String(tab.dataset.tab===id));
  }
  element('open').disabled=!!draft||selected==null||ledger.some(row=>row.lot===lots[selected]);
  const pending=draft?.changes.at(-1);
  element('pending').textContent=pending?
    lots[draft.batch]+' · '+times[pending.index]+' · '+pending.value+' °C':'暂无更正';
  element('accept').disabled=!pending;
}
for(const tab of document.querySelectorAll('nav button'))tab.onclick=()=>show(tab.dataset.tab);
const lots=['C101','C102','C103','C104','C105','C106','C107'];
const times=['08:00','09:00','10:00','11:00'];
let selected,draft;
function pickBatch(index){
  selected=index;
  const y=charts.get('overview').source.data.y;
  element('overview').querySelector('output').textContent=lots[index]+' · '+y[index]+' °C';
  show('overview');
}
function pickReading(index){
  draft.index=index;
  const value=charts.get('review').source.data.y[index];
  element('review').querySelector('output').textContent=times[index]+' · '+value+' °C';
  element('reading').value=value;
  element('apply').disabled=false;
  element('undo').disabled=!draft.changes.length;
}
element('open').onclick=()=>{
  draft={batch:selected,changes:[]};
  const start=charts.get('overview').source.data.y[selected];
  show('review');
  element('review').querySelector('h3').textContent=lots[selected]+' 分时温度（°C）';
  element('review').querySelector('output').textContent='点选测点';
  element('apply').disabled=element('undo').disabled=true;
  element('reading').value='';
  chart('review',times,[start-1,start,start-1,start-2],pickReading);
};
element('apply').onclick=()=>{
  if(!element('reading').reportValidity())return;
  const index=draft.index,value=element('reading').valueAsNumber;
  draft.changes.push({index,previous:charts.get('review').source.data.y[index],value});
  change('review',index,value);
  pickReading(index);
};
element('undo').onclick=()=>{
  const {index,previous}=draft.changes.pop();
  change('review',index,previous);
  pickReading(index);
};
element('accept').onclick=()=>{
  const {index,value}=draft.changes.at(-1),lot=lots[draft.batch],time=times[index],team=element('team').value;
  ledger.push({lot,time,value,team});
  const item=document.createElement('li');
  item.textContent=[lot,time,value+' °C',team].join(' · ');
  element('ledger').appendChild(item);
  const high=Math.max(...charts.get('review').source.data.y);
  change('overview',draft.batch,high);
  const {plot}=charts.get('review');
  shift.remove_root(plot);
  delete destinations[plot.id];
  charts.delete('review');
  draft=null;
  pickBatch(selected);
};
chart('overview',lots,[4,6,5,4,5,3,5],pickBatch);
show('overview');
globalThis.lab={services:()=>new Map(Object.entries({Bokeh,shift,charts,ledger}))};
