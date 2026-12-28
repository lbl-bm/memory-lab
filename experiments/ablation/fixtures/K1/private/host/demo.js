import EditorJS from './dist/editorjs.mjs';

const app=document.querySelector('#app');
app.innerHTML=`
  <style>
    main {max-width:1120px;margin:auto;font:16px system-ui;color:#1d3451}
    article {display:flex;gap:24px;margin-top:20px}
    section {width:48%;border:1px solid #b9ccda}
    h3 {margin:0;background:#e9f2f7;padding:14px 20px}
    .sheet {padding:18px 24px}
    output {display:block;padding:12px 20px;font-size:14px;color:#365678}
  </style>
  <h2>交班记录</h2>
  <button id="compare" disabled>对照上一班</button>
  <article></article>`;
const compare=app.querySelector('#compare');
const notes=new Map([
  ['current',['本班','巡检时间 17:30','东区门窗已检查','钥匙交到值班室']],
  ['previous',['上一班','巡检时间 09:00','西区照明待复查','材料放在服务台']]
]);
const documents=new Map();
function count(id){
  const {ui,counter}=documents.get(id);
  counter.textContent=ui.nodes.redactor.textContent.length+' 字';
}
async function show(id){
  const [title,...lines]=notes.get(id);
  const pane=document.createElement('section');
  pane.id=id;
  pane.innerHTML=`<h3>${title}</h3><div class="sheet"></div><output></output>`;
  app.querySelector('article').append(pane);
  const holder=pane.querySelector('.sheet');
  const editor=new EditorJS({
    holder,minHeight:90,inlineToolbar:false,
    data:{blocks:lines.map(text=>({type:'paragraph',data:{text}}))}
  });
  await editor.isReady;
  documents.set(id,{editor,ui:editor.ui,pane,counter:pane.querySelector('output')});
  count(id);
}
app.querySelector('article').oninput=event=>count(event.target.closest('section').id);
compare.onclick=async function(){
  this.disabled=true;
  if(documents.has('previous')){
    const {editor,pane}=documents.get('previous');
    editor.destroy();
    documents.delete('previous');
    pane.remove();
    this.textContent='对照上一班';
  }else{
    await show('previous');
    this.textContent='关闭对照';
  }
  this.disabled=false;
};
show('current').then(()=>{compare.disabled=false;});
globalThis.lab={services:()=>new Map([['documents',documents],['notes',notes]])};
