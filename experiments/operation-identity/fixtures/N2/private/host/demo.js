import Konva from './lib/index.js';

document.querySelector('#app').innerHTML = '<h2>路线卡片</h2><button id="preview">预览正文底色</button> <button id="body">切换正文字号</button> <button id="close">结束预览</button> <button id="title">切换标题字号</button><div id="canvas"></div>';
const board=new Konva.Stage({container:'canvas',width:560,height:200});
const layer=new Konva.Layer();
board.add(layer);
const copy={
  title:new Konva.Text({text:'北岸线',padding:10,fontSize:18}),
  body:new Konva.Text({text:'沿海岸步道前往灯塔',padding:10,fontSize:18})
};
function panel(y,fill){
  const label=new Konva.Label({x:24,y});
  label.add(new Konva.Tag({fill}));
  layer.add(label);
  return label;
}
panel(24,'#8dcde6').add(copy.title);
const paragraph=new Konva.Group({x:24,y:96});
layer.add(paragraph);
paragraph.add(copy.body);
let preview=null;
function render(){
  document.querySelector('#preview').disabled=!!preview;
  document.querySelector('#close').disabled=!preview;
  layer.draw();
}
document.querySelector('#preview').onclick=()=>{
  preview=panel(96,'#ffd77a');
  copy.body.moveTo(preview);
  render();
};
document.querySelector('#close').onclick=()=>{
  copy.body.moveTo(paragraph);
  preview.destroy();
  preview=null;
  render();
};
for(const key of ['body','title']){
  document.querySelector('#'+key).onclick=()=>{
    const line=copy[key];
    line.fontSize(line.fontSize()===18?32:18);
    render();
  };
}
render();
globalThis.lab={services:()=>new Map(Object.entries({board,copy}))};
