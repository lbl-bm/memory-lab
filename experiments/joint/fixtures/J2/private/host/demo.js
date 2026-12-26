const paper=require('./paper-core.js');
document.querySelector('#app').innerHTML=`
  <h2>滨河接驳线</h2>
  <button id="compare">添加比选方案</button>
  <button id="close">取消比选</button>
  <span>点击线路中间的拐点调整走向，再点一次还原。</span>
  <div><canvas id="map" width="680" height="350" style="background:#f5f7fa"></canvas></div>
  <output></output>`;
const el=id=>document.getElementById(id);
paper.setup(el('map'));
const map=paper.project;
const routes=map.activeLayer;
let serial=0;
function draw(name,label,y,ink){
  const line=new paper.Path({
    segments:[[90,y],[340,y-40],[590,y]],strokeColor:ink,strokeWidth:12,strokeJoin:'round'
  });
  const stop=x=>new paper.Shape.Circle({center:[x,y],radius:11,fillColor:'white',strokeColor:ink,strokeWidth:5});
  const caption=new paper.PointText({point:[90,y+38],content:label,fontSize:18,fillColor:ink});
  const route=new paper.Group([line,stop(90),stop(590),caption]);
  route.name=name;
}
function refresh(){
  el('compare').disabled=!!routes.children.option;
  el('close').disabled=!routes.children.option;
  document.querySelector('output').textContent=routes.children.map(group=>{
    const [line,,,label]=group.children;
    return label.content+' · '+(line.segments[1].point.y<line.firstSegment.point.y?'北绕':'南绕');
  }).join(' / ');
  map.view.update();
}
el('map').onclick=event=>{
  const point=new paper.Point(event.offsetX,event.offsetY);
  const hit=map.hitTest(point,{segments:true,tolerance:12});
  if(hit?.type!=='segment'||hit.segment.index!==1)return;
  const bend=hit.segment;
  bend.selected=true;
  bend.point.y=2*hit.item.firstSegment.point.y-bend.point.y;
  refresh();
};
el('compare').onclick=()=>{
  draw('option','方案 '+(++serial),250,'#c45528');
  refresh();
};
el('close').onclick=()=>{
  routes.children.option.remove();
  refresh();
};
draw('current','现行线',90,'#176d55');
refresh();
globalThis.lab={services:()=>new Map([['map',map]])};
