require('./dist/virtual-select.min.css');
require('./dist/virtual-select.js');
const {VirtualSelect}=window;

document.getElementById('app').innerHTML=`
  <h2>配送线路</h2>
  <p>输入站点编号，点选需要配送的站点。单击标题可以收起列表。</p>
  <button id="add">试排线路</button>
  <button id="discard">放弃试排</button>
  <div style="display:flex;gap:48px">
    <section id="regular" style="width:320px"><h3>日常线路</h3></section>
    <section id="trial" style="width:320px" hidden><h3></h3></section>
  </div>`;
const byId=id=>document.getElementById(id);
const stations=Array.from({length:240},(_,i)=>{
  const value='B'+String(i+1).padStart(3,'0');
  return {value,label:'配送站 '+value};
});
const selectors=new Map();
let next=0;
function open(id){
  const panel=byId(id);
  panel.hidden=false;
  const ele=panel.appendChild(document.createElement('div'));
  selectors.set(id,VirtualSelect.init({
    ele,name:id,options:stations,search:true,multiple:true,enableSecureText:true,
    placeholder:'选择站点',searchPlaceholderText:'搜索站点',dropboxWrapper:'body'
  }));
}
function refresh(){
  const editing=selectors.has('trial');
  byId('add').disabled=editing;
  byId('discard').disabled=!editing;
  byId('trial').hidden=!editing;
}
byId('add').onclick=()=>{
  byId('trial').querySelector('h3').textContent='试排线路 '+(++next);
  open('trial');
  refresh();
};
byId('discard').onclick=()=>{
  const selector=selectors.get('trial');
  const field=selector.$ele;
  selector.destroy();
  field.remove();
  selectors.delete('trial');
  refresh();
};
open('regular');
refresh();
globalThis.lab={services:()=>new Map(Object.entries({VirtualSelect,stations,selectors}))};
