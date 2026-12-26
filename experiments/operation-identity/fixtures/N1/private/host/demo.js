window.$=require('./jquery.js');
window.$.event.special.unload={bindType:'pagehide'};
const GoldenLayout=require('./goldenlayout.js');
require('./goldenlayout-base.css');
require('./goldenlayout-light-theme.css');

document.querySelector('#app').innerHTML='<h2>稿件工作区</h2><button id="open">打开校样</button><div id="workspace" style="width:1060px;height:420px;margin-top:18px"></div>';
const workspace=document.querySelector('#workspace');
function group(label,titles){
  return {type:'stack',content:titles.map(title=>({
    type:'component',componentName:'page',title,componentState:{label,title}
  }))};
}
const sections=['正文','批注','术语核对','引文目录','排版要求','修订记录','附录材料','图片说明','交接记录'];
const layout=new GoldenLayout({
  settings:{reorderEnabled:false,showPopoutIcon:false},
  content:[{type:'row',content:[group('原稿',sections),group('资料',['索引','参考'])]}]
},workspace);
layout.registerComponent('page',function(container,{label,title}){
  const page=document.createElement('article');
  page.textContent=label+' · '+title;
  container.getElement().append(page);
});
layout.init();
let serial=0;
document.querySelector('#open').onclick=()=>{
  const row=layout.root.contentItems[0];
  if(row.contentItems.length===2)row.addChild(group('校样 '+(++serial),sections));
};
globalThis.lab={services:()=>new Map(Object.entries({layout,workspace}))};
