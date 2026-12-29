import {Application,Text,HTMLText} from './dist/pixi.mjs';

const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    main{width:760px;margin:30px auto;font:16px system-ui;color:#18334a}
    header{display:flex;text-align:center}header span{width:50%}
    canvas{display:block;margin:12px 0}button{font:inherit;padding:6px 16px}
    output{margin-left:24px}
  </style>
  <h2>货架标牌试色</h2>
  <p>点击画布上的标牌可切换配色。左侧保留样板，右侧按到单顺序试排。</p>
  <header><span>样板 · <b id="sample">深蓝</b></span><span id="job">待试排</span></header>
  <section></section>
  <button id="next" disabled>试排下一张</button>
  <button id="discard" disabled>撤下试排</button>
  <output id="tone"></output>`;
const app=new Application();
const blue=0x204090,green=0x14702d;
let serial=0;
function place(label,x,id){
  label.anchor.set(0.5);
  label.position.set(x,100);
  label.tint=blue;
  label.eventMode='static';
  label.cursor='pointer';
  label.on('pointertap',()=>{
    label.tint=label.tint===blue?green:blue;
    el(id).textContent=label.tint===blue?'深蓝':'松绿';
  });
  app.stage.addChild(label);
}
function lettering(){
  return {fontFamily:'Arial',fontSize:42,fill:0xffffff};
}
async function start(){
  await app.init({width:760,height:200,background:0xf2f4f6,preference:'webgl',preserveDrawingBuffer:true});
  document.querySelector('section').append(app.canvas);
  place(new Text({text:'A · 100',style:lettering()}),190,'sample');
  el('next').onclick=()=>{
    const num=100+(++serial);
    const priority=serial%2===0;
    const draft=priority
      ?new HTMLText({text:'B · <b>'+num+'</b>',style:lettering()})
      :new Text({text:'B · '+num,style:lettering()});
    place(draft,570,'tone');
    el('job').textContent=(priority?'加急':'常规')+' · B'+num;
    el('tone').textContent='深蓝';
    el('next').disabled=true;
    el('discard').disabled=false;
  };
  el('discard').onclick=()=>{
    const draft=app.stage.removeChildAt(1);
    draft.destroy({style:true});
    el('job').textContent='待试排';
    el('tone').textContent='';
    el('next').disabled=false;
    el('discard').disabled=true;
  };
  globalThis.lab={services:()=>new Map(Object.entries({app,stage:app.stage,renderer:app.renderer,Text,HTMLText}))};
  el('next').disabled=false;
}
start();
