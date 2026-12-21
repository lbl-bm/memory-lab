import $ from './jquery.js';
import './DataTables.js';
import './style.css';

document.querySelector('#app').innerHTML = `
  <h1>仓库收货核对</h1>
  <div class="toolbar">
    <button id="preview">预览下一批</button>
    <button id="cancel" disabled>撤回预览</button>
    <button id="check">切换首单复核状态</button>
    <output>已入库</output>
  </div>
  <table id="receipts">
    <thead><tr><th>单号</th><th>仓区</th><th>品名</th><th>件数</th><th>状态</th></tr></thead>
  </table>`;

const names = ['量杯','冷水壶','咖啡杯','茶盘','水杯','保温壶','玻璃碗','餐盘'];
const table = $('#receipts').DataTable({
  data: names.map((name,i)=>({
    receipt:'A'+(101+i), zone:i%2?'北区':'南区', name, units:16+i, status:'待复核'
  })),
  rowId:'receipt',
  columns:['receipt','zone','name','units','status'].map(data=>({data})),
  pageLength:8,
  lengthChange:false,
  language:{search:'查找',info:'共 _TOTAL_ 单', infoFiltered:'',paginate:{previous:'上一页',next:'下一页'}}
});

let batch=0;
function display(preview) {
  $('#preview').prop('disabled',preview);
  $('#cancel').prop('disabled',!preview);
  $('output').text(preview?'第 '+batch+' 批预览':'已入库');
}
$('#preview').on('click',()=>{
  batch++;
  const arriving = names.slice(0,4).map((name,i)=>({
    receipt:'B'+(batch*100+i+1), zone:'西区', name, units:[8,11,5,13][i], status:'预览'
  }));
  table.rows.add(arriving).draw();
  display(true);
});
$('#cancel').on('click',()=>{
  table.rows((i,item)=>item.status==='预览').remove();
  table.search('').order([0,'asc']).draw();
  display(false);
});
$('#check').on('click',()=>{
  const row=table.row('#A101');
  const item=row.data();
  row.data({...item,status:item.status==='待复核'?'已复核':'待复核'}).draw(false);
});
globalThis.lab = {services:()=>new Map([['receipts',table],['jquery',$]])};
