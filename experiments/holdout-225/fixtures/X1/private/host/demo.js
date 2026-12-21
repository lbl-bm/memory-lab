import Timeline from './lib/timeline/Timeline.js';
import {DataSet} from './vendor/vis-data/dist/esm.js';
import './style.css';

const app=document.querySelector('#app');
app.innerHTML=`
  <h1>展馆排班</h1>
  <nav>
    <button id="first" disabled>6 月 12 日</button>
    <button id="second">6 月 13 日</button>
    <button id="show">试排增援班</button>
    <button id="clear" disabled>撤回试排</button>
    <button id="adjust">切换开馆岗位</button>
  </nav>
  <div id="schedule"></div>
  <output>未选择任务</output>`;

const at=(day,hour)=>new Date(2025,5,day,hour);
const groups=new DataSet([
  {id:'hall',content:'展厅',order:1},
  {id:'desk',content:'服务台',order:2}
]);
const items=new DataSet([
  {id:'open',group:'hall',content:'布展',start:at(12,8),end:at(12,11)},
  {id:'tour',group:'hall',content:'讲解',start:at(12,13),end:at(12,17)},
  {id:'guard',group:'hall',content:'通宵值守',start:at(12,21),end:at(14,1)},
  {id:'entry',group:'desk',content:'检票',start:at(12,9),end:at(12,16)},
  {id:'guide',group:'desk',content:'咨询',start:at(13,10),end:at(13,15)}
]);
const timeline=new Timeline(document.querySelector('#schedule'),items,groups,{
  start:at(12,8),end:at(12,18),showCurrentTime:false,
  groupOrder:'order',orientation:'top',margin:{item:12,axis:16}
});
const select=id=>document.querySelector('#'+id);
const status=()=>document.querySelector('output').textContent=
  items.get(timeline.getSelection())[0]?.content || '未选择任务';
timeline.on('select',status);
function changeDay(day){
  timeline.setSelection([]);
  status();
  timeline.setWindow(at(day,8),at(day,18),{animation:false});
  select('first').disabled=day===12;
  select('second').disabled=day===13;
}
select('first').onclick=()=>changeDay(12);
select('second').onclick=()=>changeDay(13);
select('show').onclick=()=>{
  groups.add({id:'support',content:'增援班',order:3});
  items.add([
    {id:'assist',group:'support',content:'分流',start:at(12,10),end:at(12,13)},
    {id:'usher',group:'support',content:'引导',start:at(13,13),end:at(13,17)}
  ]);
  select('show').disabled=true;
  select('clear').disabled=false;
};
select('clear').onclick=()=>{
  timeline.setSelection([]);
  status();
  items.remove(['assist','usher']);
  groups.remove('support');
  select('show').disabled=false;
  select('clear').disabled=true;
};
select('adjust').onclick=()=>{
  items.update({id:'open',content:items.get('open').content==='布展'?'核验展品':'布展'});
  status();
};
globalThis.lab={services:()=>new Map([['timeline',timeline],['groups',groups],['items',items]])};
