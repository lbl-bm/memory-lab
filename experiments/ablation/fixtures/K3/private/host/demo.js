const TomSelect=require('./dist/js/tom-select.base.js');
require('./dist/css/tom-select.css');

const options=`
  <option value="hall">音乐厅</option>
  <option value="stage">小剧场</option>
  <option value="loft">星空阁</option>
  <option value="court">庭院舞台</option>`;
document.querySelector('#app').innerHTML=`
  <div style="width:420px;margin:32px">
    <h2>艺术节场地安排</h2>
    <section><h3>正式演出</h3><select id="show" aria-label="正式演出">${options}</select></section>
    <section><h3>彩排</h3><select id="rehearsal" aria-label="彩排">${options}</select></section>
    <p><button id="search">查找彩排场地</button> <button id="cancel" disabled>取消试选</button></p>
    <output></output>
  </div>`;
const el=id=>document.getElementById(id);
const venues={show:el('show'),rehearsal:el('rehearsal')};
function refresh(){
  const name=field=>field.selectedOptions[0].text;
  document.querySelector('output').textContent='演出 · '+name(venues.show)+' ／ 彩排 · '+name(venues.rehearsal);
  el('search').disabled=!!venues.rehearsal.tomselect;
  el('cancel').disabled=!el('search').disabled;
}
for(const field of Object.values(venues))field.addEventListener('change',refresh);
el('search').onclick=()=>{
  new TomSelect(venues.rehearsal);
  refresh();
};
el('cancel').onclick=()=>{
  venues.rehearsal.tomselect.destroy();
  refresh();
};
new TomSelect(venues.show);
refresh();
globalThis.lab={services:()=>new Map([['venues',venues]])};
