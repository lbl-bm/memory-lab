import './demo.css';
import {Notifications} from './notifications.js';
import {Library,PaintQueue} from './edition.js';
import {Archive} from './archive.js';
import {Outbox} from './outbox.js';
import {ProofWindow} from './proof.js';

document.getElementById('app').innerHTML=`
  <h2>产品快讯 · 送审台</h2>
  <p>从主稿创建独立校样。送审会冻结正文，退出后可在发件记录继续查看回执。</p>
  <nav>
    <button id="fork">新建校样</button><button id="send">送审</button>
    <button id="exit">关闭校样</button>
  </nav>
  <section><div id="main"></div><div id="proof"></div></section>
  <h3>发件记录</h3><ol id="history"></ol>
  <p>最近三份底稿 <select id="compare"></select> <span id="base"></span></p>
  <footer>审阅方 · 最近一份
    <button id="read">标为已阅</button><button id="approve">通过</button>
  </footer>`;
const el=id=>document.getElementById(id);
const windows=new Map(),library=new Library(),transport=new Notifications(),paint=new PaintQueue();
const archive=new Archive(el('history'),transport);
const outbox=new Outbox(library,archive,transport);
const desk={windows,library,transport,paint,archive,outbox};
function display(slot,file){
  windows.set(slot,new ProofWindow(el(slot),file,desk));
}
function refresh(){
  const phase=windows.get('proof')?.phase;
  el('fork').disabled=!!phase;
  el('send').disabled=phase!=='editing';
  el('exit').disabled=phase!=='sent';
  el('read').disabled=el('approve').disabled=!library.issues.size;
  el('compare').disabled=!library.issues.size;
}
el('fork').onclick=()=>{
  el('base').textContent='';
  const source=windows.get('main').sheet.file;
  display('proof',library.create('校样 '+(outbox.serial+1),source.text));
  refresh();
};
el('send').onclick=()=>{
  windows.get('proof').send();
  refresh();
};
el('proof').addEventListener('sent',()=>{
  const select=el('compare');
  select.replaceChildren(new Option('查看底稿',''));
  for(const key of library.recent.keys())select.add(new Option(key,key));
  refresh();
});
el('exit').onclick=()=>{
  windows.get('proof').close();
  windows.delete('proof');
  refresh();
};
function respond(state){
  outbox.update([...library.issues.keys()].at(-1),state);
}
el('read').onclick=()=>respond('已阅');
el('approve').onclick=()=>respond('通过');
el('compare').onchange=()=>{
  el('base').textContent=library.original(el('compare').value)??'';
};
display('main',library.create('主稿','周三更新'));
transport.post('desk',{type:'receipt',state:'内部'});
windows.get('main').sheet.status.follow('desk');
refresh();
globalThis.lab={services:()=>new Map(Object.entries(desk))};
