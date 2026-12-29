import './tinymce.js';
import './themes/silver/theme.js';
import './icons/default/icons.js';
import './skins/ui/oxide/skin.css';
import './skins/ui/oxide/content.inline.css';
import './plugins/lists/plugin.js';
import './plugins/link/plugin.js';
import './plugins/searchreplace/plugin.js';
import './plugins/autosave/plugin.js';
import './plugins/wordcount/plugin.js';

const {tinymce}=window;
const editors=new Map();
const byId=id=>document.getElementById(id);
byId('app').innerHTML=`
  <style>
    main{max-width:780px;margin:auto}section{margin:24px 0}
    article{padding:8px 16px;border:1px solid #ddd;min-height:54px}
    output{font-size:14px;font-weight:normal;margin-left:16px}
  </style>
  <h2>帮助中心文案</h2>
  <button id="open" disabled>打开退货说明</button>
  <button id="close" disabled>关闭退货说明</button>
  <section id="shipping"></section>
  <section id="returns" hidden></section>`;
async function show(name,title,text){
  const panel=byId(name);
  panel.hidden=false;
  panel.innerHTML=`<h3>${title}<output>已发布</output></h3><div id="${name}-bar"></div>
    <article id="${name}-body"><p>${text}</p></article>`;
  const state=panel.querySelector('output');
  const [editor]=await tinymce.init({
    target:panel.querySelector('article'),inline:true,skin:false,content_css:false,
    fixed_toolbar_container:'#'+name+'-bar',toolbar_persist:true,menubar:false,
    plugins:'lists link searchreplace autosave wordcount',
    toolbar:'undo redo | bold italic | bullist numlist link searchreplace | restoredraft',
    autosave_interval:'1s',
    setup(editor){
      editor.on('input change Undo Redo',()=>{state.textContent='编辑中';});
      editor.on('StoreDraft',()=>{state.textContent='已备份';});
      editor.on('RestoreDraft',()=>{state.textContent='已恢复';});
    }
  });
  editors.set(name,editor);
}
byId('open').onclick=async()=>{
  byId('open').disabled=true;
  await show('returns','退货说明','Returns');
  byId('close').disabled=false;
};
byId('close').onclick=()=>{
  byId('close').disabled=true;
  editors.get('returns').remove();
  editors.delete('returns');
  byId('returns').replaceChildren();
  byId('returns').hidden=true;
  byId('open').disabled=false;
};
show('shipping','发货说明','Shipping').then(()=>{byId('open').disabled=false;});
globalThis.lab={services:()=>new Map(Object.entries({tinymce,editors}))};
