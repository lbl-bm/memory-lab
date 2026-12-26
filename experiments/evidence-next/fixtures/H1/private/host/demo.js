import {Terminal} from './src/browser/public/Terminal';
import './css/xterm.css';

document.querySelector('#app').innerHTML = '<h2>排版任务</h2><button id="open">新建预览</button><button id="close">结束预览</button><button id="archive">查看上次输出</button> <output></output><section id="workspace"></section>';
const workspace=document.querySelector('#workspace');
const tabs={active:null,main:null,history:[]};
let serial=0;
function panel(name,label){
  const box=document.createElement('section');
  box.id=name;
  box.innerHTML='<h3></h3><button>切换全屏预览</button> <span></span><div></div>';
  box.querySelector('h3').textContent=label;
  workspace.append(box);
  const terminal=new Terminal({rows:4,cols:48,scrollback:100});
  terminal.open(box.querySelector('div'));
  const status=box.querySelector('span');
  const update=buffer=>{status.textContent=buffer.type==='normal'?'普通输出':'全屏输出';};
  terminal.buffer.onBufferChange(update);
  update(terminal.buffer.active);
  terminal.write(label,()=>{box.dataset.ready='true';});
  box.querySelector('button').onclick=()=>{
    terminal.write(terminal.buffer.active.type==='normal'?'\x1b[?1049hPreview':'\x1b[?1049l');
  };
  return {box,terminal,update};
}
tabs.main=panel('main','Master');
document.querySelector('#open').onclick=()=>{
  if(!tabs.active)tabs.active=panel('preview','Draft '+(++serial));
};
document.querySelector('#close').onclick=()=>{
  const tab=tabs.active;
  if(!tab)return;
  tabs.history.push(tab.terminal.buffer);
  if(tabs.history.length>4)tabs.history.shift();
  tab.terminal.dispose();
  tab.box.remove();
  tabs.active=null;
};
document.querySelector('#archive').onclick=()=>{
  document.querySelector('output').textContent=tabs.history.at(-1)?.normal.getLine(0)?.translateToString(true)??'';
};
globalThis.lab={services:()=>new Map(Object.entries({tabs,workspace}))};
