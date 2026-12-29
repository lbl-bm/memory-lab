const echarts=require('./echarts.js');
document.querySelector('#app').innerHTML=`
  <h2>物流线路调度</h2>
  <p>依次预览五条线路的加急班次。点击橙色线路核对后确认。点击返程图中的线路可查看班次。</p>
  <button id="next">新建加急预览</button>
  <button id="accept" disabled>确认并关闭</button>
  <span id="status"></span>
  <div style="display:flex;gap:12px">
    <section><h3>发车</h3><div id="outbound"></div><output id="selection"></output></section>
    <section><h3>返程</h3><div id="inbound"></div><output id="detail"></output></section>
  </div>`;
const el=id=>document.getElementById(id);
const boards=new Map();
const routes=['中区','东区','南区','西区','北区'];
let accepted=0,preview=false;
function publish(id){
  const outward=id==='outbound';
  const data=routes.map((name,i)=>{
    const checking=outward && preview && i===accepted;
    const fast=outward && (i<accepted || checking);
    return {
      id:name,name,value:fast?15:30,
      coords:outward?[[0,i],[10,i]]:[[10,i],[0,i]],
      lineStyle:{color:checking?'#e56b22':fast?'#188253':'#336698'},
      effect:{period:fast?1.5:3}
    };
  });
  boards.get(id).setOption({
    animation:false,
    grid:{top:30,bottom:30,left:60,right:20},
    xAxis:{min:0,max:10,show:false},
    yAxis:{type:'category',data:routes,inverse:true,boundaryGap:false,axisLine:{show:false},axisTick:{show:false}},
    series:[{
      id:'shifts',type:'lines',coordinateSystem:'cartesian2d',
      lineStyle:{width:10,opacity:1},emphasis:{disabled:true},
      effect:{show:true,loop:true,symbol:'circle',symbolSize:14,color:'#242536',trailLength:0,delay:0},
      data
    }]
  },{notMerge:true});
}
for(const id of ['outbound','inbound']){
  const chart=echarts.init(el(id),null,{renderer:'svg',width:540,height:300});
  boards.set(id,chart);
  publish(id);
  chart.on('click',event=>{
    if(event.seriesType!=='lines')return;
    const info=event.name+' · '+event.value+' 分钟';
    if(id==='inbound')el('detail').textContent=info;
    else if(preview){
      el('selection').textContent=info;
      el('accept').disabled=event.dataIndex!==accepted;
    }
  });
}
function refresh(){
  el('status').textContent=preview?'预览 '+(accepted+1)+' · '+routes[accepted]:'已确认 '+accepted+' 条线路';
  el('next').disabled=preview || accepted===routes.length;
  el('accept').disabled=true;
  el('selection').textContent='';
}
el('next').onclick=()=>{
  preview=true;
  publish('outbound');
  refresh();
};
el('accept').onclick=()=>{
  accepted++;
  preview=false;
  publish('outbound');
  refresh();
};
refresh();
globalThis.lab={services:()=>new Map(Object.entries({boards,echarts}))};
