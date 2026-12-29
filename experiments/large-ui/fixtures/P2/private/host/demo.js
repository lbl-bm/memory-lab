const ace=require('./src-noconflict/ace.js');
require('./src-noconflict/ext-language_tools.js');
ace.config.set('basePath','/');

document.getElementById('app').innerHTML=`
  <h2>发货通知模板</h2>
  <p>首行是可用字段名。在下一行键入字段前缀，按 Ctrl + 空格查看建议，再按 Enter 插入。</p>
  <button id="add">新建草稿</button>
  <button id="discard">放弃草稿</button>
  <section id="current"><h3>现行模板</h3></section>
  <section id="draft" hidden><h3></h3></section>`;
const element=id=>document.getElementById(id);
const documents=new Map();
let serial=0;
function openTemplate(id,fields){
  const panel=element(id);
  panel.hidden=false;
  const area=panel.appendChild(document.createElement('div'));
  area.style.cssText='width:660px;height:135px;border:1px solid #a5b3c2';
  area.textContent=fields+'\n';
  const editor=ace.edit(area,{enableBasicAutocompletion:true,fontSize:16});
  documents.set(id,editor);
}
function refresh(){
  const editing=documents.has('draft');
  element('add').disabled=editing;
  element('discard').disabled=!editing;
  element('draft').hidden=!editing;
}
element('add').onclick=()=>{
  element('draft').querySelector('h3').textContent='草稿 '+(++serial);
  openTemplate('draft','warehouse wholesale');
  refresh();
};
element('discard').onclick=()=>{
  const editor=documents.get('draft');
  editor.destroy();
  editor.container.remove();
  documents.delete('draft');
  refresh();
};
openTemplate('current','dispatch deadline');
refresh();
globalThis.lab={services:()=>new Map(Object.entries({ace,documents}))};
