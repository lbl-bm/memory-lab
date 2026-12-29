import * as monaco from './esm/vs/editor/editor.api.js';
import './esm/vs/features/codeEditor/register.js';
import './esm/vs/features/wordHighlighter/register.js';
import './esm/vs/features/bracketMatching/register.js';
import './esm/vs/features/linesOperations/register.js';
import './esm/vs/features/cursorUndo/register.js';

document.querySelector('#app').innerHTML=`
  <h2>发货文案校对</h2>
  <button id="open">新建草稿</button>
  <button id="close" disabled>放弃草稿</button>
  <h3>常用模板</h3><div id="template" style="width:680px;height:160px"></div>
  <button id="proof">核对模板清样</button><div id="copy" hidden style="width:680px;height:160px"></div>
  <section hidden><h3></h3><div id="draft" style="width:680px;height:160px"></div></section>`;
const panel=document.querySelector('section');
const editors=new Map();
let serial=0;
function edit(id,file,text){
  const model=monaco.editor.createModel(text,'plaintext',monaco.Uri.parse('inmemory://dispatch/'+file+'.txt'));
  const editor=monaco.editor.create(document.getElementById(id),{
    model,minimap:{enabled:false},fontSize:16,scrollBeyondLastLine:false,
    ariaLabel:id,occurrencesHighlight:'singleFile'
  });
  editors.set(id,editor);
}
const open=document.getElementById('open'),close=document.getElementById('close');
open.onclick=()=>{
  open.disabled=true;
  close.disabled=false;
  panel.hidden=false;
  panel.querySelector('h3').textContent='草稿 '+(++serial);
  edit('draft','draft-'+serial,'parcel ready\nparcel sent');
};
close.onclick=()=>{
  const editor=editors.get('draft'),model=editor.getModel();
  editor.setModel(null);
  editor.dispose();
  model.dispose();
  editors.delete('draft');
  document.getElementById('draft').replaceChildren();
  panel.hidden=true;
  open.disabled=false;
  close.disabled=true;
};
const proof=document.getElementById('proof'),copy=document.getElementById('copy');
proof.onclick=()=>{
  if(copy.hidden){
    copy.hidden=false;
    editors.set('copy',monaco.editor.create(copy,{
      model:editors.get('template').getModel(),readOnly:true,minimap:{enabled:false},fontSize:16
    }));
    proof.textContent='收起清样';
  }else{
    editors.get('copy').dispose();
    editors.delete('copy');
    copy.replaceChildren();
    copy.hidden=true;
    proof.textContent='核对模板清样';
  }
};
edit('template','template','order placed\norder shipped');
globalThis.lab={services:()=>new Map(Object.entries({editors,monaco}))};
