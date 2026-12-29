import './demo.css';
import {Cube} from './cube.js';
import {Directory} from './dimensions.js';
import {Reuse} from './window.js';
import {Comparisons} from './comparisons.js';
import {Commands,Workbook} from './workbook.js';

const records=[];
for(let depot=0;depot<24;depot++){
  for(let family=0;family<16;family++){
    for(let period=0;period<3;period++){
      records.push({depot,family,period,urgent:(depot+family)%3===0,units:depot+2*family+period+1});
    }
  }
}

const panel=`
  <h2></h2>
  <div class="tools">
    <label>分组 <select data-action="group">
      <option value="depot">仓库</option><option value="family">品类</option>
    </select></label>
    <label><input type="checkbox" data-action="filter"> 仅加急</label>
    <span class="count"></span>
  </div>
  <div class="head"><span>分组</span><span>一月</span><span>二月</span><span>三月</span><span>合计</span></div>
  <div class="viewport"><table><tbody></tbody></table></div>
  <div class="tools"><output></output><button data-action="page">下一屏</button></div>
  <div class="tools"><button data-action="adjust">三月 +10</button><button data-action="undo">撤销</button></div>`;
document.querySelector('#app').innerHTML=`
  <header><h1>一季度补货测算</h1>
  <button id="open">新建测算</button><button id="save">留作比较并关闭</button></header>
  <p>点击行名选择分组。同维度的工作区同步定位。调整只影响本表。</p>
  <div class="sheets">
    <section id="resident">${panel}</section>
    <section id="trial" hidden>${panel}</section>
    <aside><h2>历史比较</h2><nav></nav><div id="detail"></div></aside>
  </div>`;
const el=id=>document.getElementById(id);
const services={
  cube:new Cube(records),directory:new Directory(),pool:new Reuse(),commands:new Commands(),
  comparisons:new Comparisons(document.querySelector('nav'),el('detail'))
};
const book=new Workbook(services);
book.mount('resident',el('resident'));
el('resident').querySelector('h2').textContent='月度计划';
el('save').disabled=true;
el('open').onclick=()=>{
  el('open').disabled=true;
  const number=book.mount('trial',el('trial'));
  el('trial').querySelector('h2').textContent='测算 '+number;
  el('save').disabled=false;
};
el('save').onclick=async()=>{
  el('save').disabled=true;
  await book.save('trial');
  el('open').disabled=false;
};
globalThis.lab={services:()=>new Map(Object.entries({...services,book,workspaces:book.workspaces}))};
