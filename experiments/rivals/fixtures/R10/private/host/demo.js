const OpenSeadragon=require('./build/openseadragon/openseadragon.js');
const el=id=>document.getElementById(id);
el('app').innerHTML=`
  <style>
    main{margin:24px;font:16px system-ui;color:#243551}
    article{display:flex;gap:30px;margin-top:20px}
    .drawing{width:560px;height:350px;background:#17283e;margin-top:12px}
    output{float:right}
  </style>
  <h2>仓库平面图核对</h2>
  <button id="open">查看下一稿</button>
  <button id="close" disabled>关闭修订稿</button>
  <article>
    <section id="original"><strong>施工底图</strong><output></output><div class="drawing"></div></section>
    <section id="revision" hidden><strong></strong><output></output><div class="drawing"></div></section>
  </article>`;

const navImages={};
for(const [control,name] of Object.entries({zoomIn:'zoomin',zoomOut:'zoomout',home:'home'})){
  navImages[control]={};
  for(const [state,file] of Object.entries({REST:'rest',GROUP:'grouphover',HOVER:'hover',DOWN:'pressed'})){
    navImages[control][state]=require('./build/openseadragon/images/'+name+'_'+file+'.png');
  }
}
function plan(revision){
  const sheet=document.createElement('canvas');
  sheet.width=1120;
  sheet.height=700;
  const pen=sheet.getContext('2d');
  pen.fillStyle='#f2f4ef';
  pen.fillRect(0,0,1120,700);
  pen.lineWidth=5;
  pen.strokeStyle='#164369';
  pen.font='bold 26px sans-serif';
  for(let row=0;row<3;row++){
    for(let col=0;col<5;col++){
      const x=50+210*col,y=60+200*row;
      pen.fillStyle=revision&&col===3&&row===1?'#f3ad64':'#c2dfeb';
      pen.fillRect(x,y,178,160);
      pen.strokeRect(x,y,178,160);
      pen.fillStyle='#164369';
      pen.fillText('ABC'[row]+(col+1),x+68,y+60);
      pen.fillText((col===3&&row===1?38+revision:38)+' m²',x+46,y+112);
    }
  }
  return sheet.toDataURL();
}
const drawings=new Map();
let serial=0;
function show(id,number){
  const panel=el(id),status=panel.querySelector('output');
  status.textContent='载入中';
  const view=OpenSeadragon({
    element:panel.querySelector('.drawing'),hash:id+'-'+number,
    prefixUrl:'',navImages,showFullPageControl:false,autoHideControls:false,
    showNavigator:true,navigatorSizeRatio:0.25,navigatorAutoFade:false,
    animationTime:0.4,blendTime:0,
    tileSources:{type:'image',url:plan(number)}
  });
  function describe(){
    const zoom=view.viewport.getZoom(true)/view.viewport.getHomeZoom();
    const x=view.viewport.getCenter(true).x;
    status.textContent=zoom<1.1?'全图':(x>0.6?'东区':x<0.4?'西区':'中区')+' · '+Math.round(zoom*100)+'%';
  }
  view.addHandler('open',describe);
  view.addHandler('animation-finish',describe);
  drawings.set(id,view);
}
el('open').onclick=()=>{
  el('revision').hidden=false;
  el('revision').querySelector('strong').textContent='修订稿 '+(++serial);
  show('revision',serial);
  el('open').disabled=true;
  el('close').disabled=false;
};
el('close').onclick=()=>{
  drawings.get('revision').destroy();
  drawings.delete('revision');
  el('revision').hidden=true;
  el('open').disabled=false;
  el('close').disabled=true;
};
show('original',0);
globalThis.lab={services:()=>new Map(Object.entries({OpenSeadragon,drawings}))};
