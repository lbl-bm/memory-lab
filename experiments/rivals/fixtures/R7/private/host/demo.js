const {HyperFormula}=require('./dist/hyperformula.full.js');
const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    table {border-collapse:collapse;margin:16px 0}
    th,td {padding:8px;border:1px solid #ccc;text-align:right;min-width:80px}
    td button {width:100%;text-align:right}
    input {width:5em}
  </style>
  <h2>采购报价表</h2>
  <button id="pack">去掉包装</button>
  <button id="restore">恢复包装</button>
  <table>
    <thead><tr><th>行</th><th>项目 A</th><th>数量 B</th><th>单价 C</th><th>金额 D</th></tr></thead>
    <tbody id="rows"></tbody>
  </table>
  <p>金额公式　<output id="formula"></output></p>
  <p>不含包装的配送含税价　<output id="taxed"></output></p>
  <label>增购附件数量 <input id="quantity" type="number" min="1" value="1"></label>
  <button id="quote">试算总价</button>
  <button id="pickup">改为自提</button>
  <button id="delivery">撤销自提</button>
  <button id="cancel">放弃试算</button>`;

const sheet=HyperFormula.buildFromArray([
  ['底座',2,120,'=B1*C1'],
  ['包装',1,15,'=B2*C2'],
  ['运费',1,20,'=B3*C3'],
  ['配送小计',null,null,'=D1+IFERROR(D2,0)+IFERROR(D3,0)']
],{licenseKey:'gpl-v3'});
function render(){
  const values=sheet.getSheetValues(0);
  el('rows').replaceChildren();
  el('formula').textContent='';
  for(const [row,valuesRow] of values.entries()){
    const tr=el('rows').insertRow();
    tr.insertCell().textContent=row+1;
    for(const value of valuesRow.slice(0,3))tr.insertCell().textContent=value;
    const amount=document.createElement('button');
    amount.textContent=valuesRow[3];
    amount.onclick=()=>{el('formula').textContent=sheet.getCellFormula({sheet:0,col:3,row});};
    tr.insertCell().append(amount);
  }
  const packed=values[1][0]==='包装';
  const quoting=values.at(-1)[0]==='含附件总价';
  const pickup=values[1][0]==='自提小计';
  el('taxed').textContent=!packed&&!quoting?sheet.calculateFormula('=ROUND(D3*1.13,2)',0):'';
  el('pack').disabled=!packed;
  el('restore').disabled=packed||quoting;
  el('quantity').disabled=el('quote').disabled=packed||quoting;
  el('pickup').disabled=!quoting||pickup;
  el('delivery').disabled=!pickup;
  el('cancel').disabled=!quoting||pickup;
}
el('pack').onclick=()=>{
  sheet.removeRows(0,[1,1]);
  render();
};
el('restore').onclick=el('delivery').onclick=()=>{
  sheet.undo();
  render();
};
el('quote').onclick=()=>{
  const quantity=el('quantity').valueAsNumber;
  if(!Number.isInteger(quantity)||quantity<1)return;
  sheet.setCellContents({sheet:0,col:0,row:3},[['含附件总价',quantity,35,'=D3+B4*C4']]);
  render();
};
el('pickup').onclick=()=>{
  sheet.batch(()=>{
    sheet.removeRows(0,[1,1]);
    sheet.setCellContents({sheet:0,col:0,row:1},'自提小计');
  });
  render();
};
el('cancel').onclick=()=>{
  sheet.undo();
  sheet.clearRedoStack();
  el('quantity').value='1';
  render();
};
render();
globalThis.lab={services:()=>new Map(Object.entries({HyperFormula,sheet}))};
