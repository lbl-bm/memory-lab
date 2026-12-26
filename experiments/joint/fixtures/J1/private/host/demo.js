window.Sortable=require('./Sortable.js');
window.Slick=require('./slick.core.js');
require('./slick.interactions.js');
require('./slick.grid.js');
require('./slick.groupitemmetadataprovider.js');
require('./slick.dataview.js');
require('./slick.draggablegrouping.js');
require('./slick.grid.css');
require('./slick.draggablegrouping.css');

const app=document.querySelector('#app');
app.innerHTML=`
  <style>
    main {font:15px system-ui;max-width:1100px;margin:auto;color:#233344}
    article {display:flex;gap:24px}
    .orders {height:340px;width:510px;border:1px solid #b2bdc8}
    .slick-header-column,.slick-group {background:#e4eff9}
    .slick-dropzone {background:#f7f7ee}
    .slick-cell {padding-left:6px}
    .slick-dropped-grouping {z-index:auto}
  </style>
  <h2>仓库出货单</h2>
  <button id="compare">对比昨日</button>
  <article></article>`;
const sheets=new Map();
function show(day,label,offset){
  const pane=document.createElement('section');
  pane.id=day;
  pane.innerHTML=`<h3>${label}</h3><div class="orders"></div>`;
  app.querySelector('article').append(pane);
  const rows=Array.from({length:6},(_,id)=>({
    id,warehouse:id%2?'南仓':'北仓',order:label+'-'+(id+1),units:20+offset+id
  }));
  const columns=[
    {id:'warehouse',field:'warehouse',name:'仓库',width:145,grouping:{getter:'warehouse'}},
    {id:'order',field:'order',name:'出货单',width:170},
    {id:'units',field:'units',name:'箱数',width:140}
  ];
  const metadata=new Slick.Data.GroupItemMetadataProvider();
  const grouping=new Slick.DraggableGrouping({dropPlaceHolderText:'拖动仓库列到此处分组'});
  const data=new Slick.Data.DataView({groupItemMetadataProvider:metadata});
  const grid=new Slick.Grid(pane.querySelector('.orders'),data,columns,{
    createPreHeaderPanel:true,showPreHeaderPanel:true,preHeaderPanelHeight:35,rowHeight:30,
    enableColumnReorder:grouping.getSetupColumnReorder.bind(grouping)
  });
  grid.registerPlugin(metadata);
  grid.registerPlugin(grouping);
  data.onRowCountChanged.subscribe(()=>{grid.updateRowCount();grid.render();});
  data.onRowsChanged.subscribe((_,args)=>{grid.invalidateRows(args.rows);grid.render();});
  data.setItems(rows);
  sheets.set(day,grid);
}
show('today','今日',10);
app.querySelector('#compare').onclick=function(){
  if(sheets.has('yesterday')){
    const grid=sheets.get('yesterday');
    const data=grid.getData();
    grid.destroy(true);
    data.destroy();
    sheets.delete('yesterday');
    document.querySelector('#yesterday').remove();
    this.textContent='对比昨日';
  }else{
    show('yesterday','昨日',0);
    this.textContent='关闭对比';
  }
};
globalThis.lab={services:()=>new Map([['sheets',sheets]])};
