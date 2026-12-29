const Handsontable=require('./handsontable/dist/handsontable.full.js');
const {HyperFormula}=require('./hyperformula/dist/hyperformula.full.js');
require('./handsontable/styles/handsontable.css');
require('./handsontable/styles/ht-theme-main.css');

const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <h2>车队里程核算</h2>
  <h3>运价表</h3>
  <div id="rates" class="ht-theme-main"></div>
  <h3>派车计划</h3>
  <p>
    <button id="preview">载入备选方案</button>
    <button id="restore" disabled>恢复原计划</button>
    <span id="plan">常规班次</span>
  </p>
  <div id="routes" class="ht-theme-main"></div>
  <p>选中金额　<output id="charge"></output></p>`;
const engine=HyperFormula.buildEmpty({licenseKey:'internal-use-in-handsontable'});
const common={
  licenseKey:'non-commercial-and-evaluation',
  width:700,height:170,colWidths:[160,140,140,180],rowHeaders:true,
  columns:[{readOnly:true},{type:'numeric'},{type:'numeric',readOnly:true},{readOnly:true}]
};
const rates=new Handsontable(el('rates'),{
  ...common,formulas:{engine,sheetName:'Rates'},
  colHeaders:['车型','每公里单价','出车费','百公里费用'],
  data:[['厢式车',3,20,'=B1*100+C1'],['平板车',4,30,'=B2*100+C2']]
});
function plan(number){
  const rows=[
    ['东站',40,2,'=(B1*Rates!B1+Rates!C1)*C1'],
    ['南港',60,1,'=(B2*Rates!B2+Rates!C2)*C2']
  ];
  if(number)rows.push(['增派 '+number,80+number,3,'=(B3*Rates!B1+Rates!C1)*C3']);
  return rows;
}
const routes=new Handsontable(el('routes'),{
  ...common,formulas:{engine},
  colHeaders:['目的地','里程','车次','合计费用'],
  data:plan(0),
  afterSelectionEnd(row,col){
    if(row>=0&&col===3){
      el('charge').textContent=this.getDataAtCell(row,0)+'　'+this.getDataAtCell(row,3)+' 元';
    }
  }
});
let number=0;
async function show(next){
  await routes.loadData(plan(next));
  el('plan').textContent=next?'备选方案 '+next:'常规班次';
  el('charge').textContent='';
  el('preview').disabled=!!next;
  el('restore').disabled=!next;
}
el('preview').onclick=()=>show(++number);
el('restore').onclick=()=>show(0);
globalThis.lab={services:()=>new Map(Object.entries({Handsontable,HyperFormula,engine,rates,routes}))};
