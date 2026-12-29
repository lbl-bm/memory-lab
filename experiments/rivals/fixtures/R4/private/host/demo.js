const G2=require('./lib/index.js');
document.querySelector('#app').innerHTML=`
  <h2>周转仓负荷核对</h2>
  <p>蓝柱为今日出库件数。选择一个预案后，点击橙点和同一时段的蓝柱核对差额。</p>
  <label>排班预案 <select id="plan"></select></label>
  <button id="show">叠加预案</button>
  <button id="close" disabled>关闭预案</button>
  <div id="loads"></div>
  <p>今日 <output id="actual"></output></p>
  <p>预案 <output id="estimate"></output></p>
  <p>差额 <output id="difference"></output></p>`;
const el=id=>document.getElementById(id);
const slots=['08时','10时','12时','14时','16时'];
const plans=new Map([
  ['东区早班',[32,60,43,75,50]],
  ['东区午班',[15,40,71,82,67]],
  ['西区早班',[57,83,45,32,56]],
  ['西区午班',[22,60,82,76,53]],
  ['机动班',[50,70,65,82,60]]
]);
for(const name of plans.keys())el('plan').add(new Option(name,name));
const chart=new G2.Chart({container:'loads',width:800,height:380,renderer:'svg',padding:[24,40,36,60]});
chart.animate(false);
chart.tooltip(false);
chart.legend(false);
chart.scale({slot:{type:'cat',range:[0.1,0.9]},amount:{sync:'loads',min:0,nice:false}});
const readings={};
function inspect(id,event){
  const {slot,amount}=event.data.data;
  readings[id]={slot,amount};
  el(id).textContent=slot+' · '+amount+' 件';
  const {actual,estimate}=readings;
  el('difference').textContent=actual&&actual.slot===estimate?.slot?(estimate.amount-actual.amount)+' 件':'';
}
const data=values=>values.map((amount,i)=>({slot:slots[i],amount}));
const current=chart.createView();
current.data(data([25,75,100,50,40]));
current.interval().position('slot*amount').color('#336998');
current.on('interval:click',event=>inspect('actual',event));
chart.render();
let forecast;
function refresh(){
  el('plan').disabled=el('show').disabled=!!forecast;
  el('close').disabled=!forecast;
  chart.render();
}
el('show').onclick=()=>{
  forecast=chart.createView();
  forecast.data(data(plans.get(el('plan').value)));
  forecast.axis(false);
  forecast.point().position('slot*amount').shape('circle').size(10).color('#d75013');
  forecast.on('point:click',event=>inspect('estimate',event));
  refresh();
};
el('close').onclick=()=>{
  chart.removeView(forecast);
  forecast=null;
  delete readings.estimate;
  el('estimate').textContent=el('difference').textContent='';
  refresh();
};
globalThis.lab={services:()=>new Map(Object.entries({chart,plans,G2}))};
