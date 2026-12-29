const vega=require('./vega.js');
document.querySelector('#app').innerHTML=`
  <h2>本周门店销量</h2>
  <p>点击柱子查看销量。添加分店后，可分别选择两家店的商品。</p>
  <label>分店 <select id="branch"></select></label>
  <button id="add" disabled>添加对比</button>
  <button id="remove" disabled>移除对比</button>
  <button id="average" disabled>切换全区基准</button>
  <div id="report"></div>`;
const el=id=>document.getElementById(id);
const shops=new Map([
  ['总店',[42,68,54]],['东街',[62,35,46]],['南门',[45,50,39]],
  ['西路',[33,65,47]],['北站',[58,39,61]],['滨江',[37,59,49]],['全区基准',[48,51,52]]
]);
function sales(branch){
  return shops.get(branch).map((units,slot)=>({
    branch,slot,units,product:['咖啡','茶饮','果汁'][slot]
  }));
}
for(const name of shops.keys())if(name!=='总店'&&name!=='全区基准')el('branch').add(new Option(name,name));
const spec={
  width:730,height:290,padding:20,
  signals:[{name:'queries',value:0,on:[{events:'click',update:'queries + 1'}]}],
  data:[{name:'sales',values:[...sales('总店'),...sales('全区基准')]}],
  marks:[{
    type:'text',name:'counter',encode:{update:{x:{value:350},y:{value:285},
      text:{signal:"'查询 ' + queries + ' 次'"},fontSize:{value:14}}}
  },{
    type:'group',name:'stores',
    from:{facet:{data:'sales',name:'items',groupby:'branch'}},
    encode:{enter:{x:{signal:"datum.branch === '总店' ? 0 : 370"},width:{value:340},height:{value:280}}},
    signals:[{name:'choice',value:-1,on:[{
      events:{type:'click',source:'scope',markname:'columns'},update:'datum.slot'
    }]}],
    marks:[
      {type:'text',name:'headings',encode:{enter:{
        text:{signal:'parent.branch'},x:{value:15},y:{value:30},fontSize:{value:20}
      }}},
      {type:'rect',name:'columns',from:{data:'items'},encode:{
        enter:{x:{signal:'20 + 105 * datum.slot'},width:{value:64},
          y:{signal:'205 - datum.units * 2'},y2:{value:205},cursor:{value:'pointer'}},
        update:{fill:{signal:"datum.slot === choice ? '#e87020' : '#317596'"}}
      }},
      {type:'text',name:'captions',from:{data:'items'},encode:{enter:{
        text:{field:'product'},align:{value:'center'},fontSize:{value:15},
        x:{signal:'52 + 105 * datum.slot'},y:{value:227}
      }}},
      {type:'text',name:'totals',from:{data:'items'},encode:{
        enter:{x:{value:15},y:{value:265},fontSize:{value:17}},
        update:{text:{signal:"datum.slot === choice ? datum.product + ' · ' + datum.units + ' 杯' : ''"}}
      }}
    ]
  }]
};
const view=new vega.View(vega.parse(spec),{renderer:'svg',container:el('report')});
async function refresh(compare){
  el('average').disabled=true;
  el('add').disabled=el('remove').disabled=el('branch').disabled=true;
  const changes=vega.changeset(),branch=el('branch').value;
  if(compare)changes.insert(sales(branch));
  else changes.remove(row=>row.branch===branch);
  await view.change('sales',changes).runAsync();
  el('branch').disabled=el('add').disabled=compare;
  el('remove').disabled=!compare;
  el('average').disabled=compare;
}
el('add').onclick=()=>refresh(true);
el('remove').onclick=()=>refresh(false);
let average=true;
el('average').onclick=async()=>{
  el('average').disabled=el('add').disabled=true;
  const changes=vega.changeset();
  if(average)changes.remove(row=>row.branch==='全区基准');
  else changes.insert(sales('全区基准'));
  await view.change('sales',changes).runAsync();
  average=!average;
  el('add').disabled=average;
  el('average').disabled=false;
};
view.runAsync().then(()=>{el('average').disabled=false;});
globalThis.lab={services:()=>new Map(Object.entries({view,vega}))};
