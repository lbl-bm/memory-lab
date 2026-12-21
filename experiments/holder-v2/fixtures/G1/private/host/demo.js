import { Grid, ModuleRegistry } from '@ag-grid-community/core';
import { ClientSideRowModelModule } from './community-modules/client-side-row-model/src/main';
import './styles/ag-grid.css';
import './styles/ag-theme-alpine.css';
import './style.css';

ModuleRegistry.registerModules([ClientSideRowModelModule]);
const app = document.getElementById('app');
app.innerHTML = `
  <header><div><small>仓储中心 / 华东</small><h1>库存工作台</h1></div>
    <nav><button id="summary">库存概览</button><button id="orders">补货计划</button></nav>
  </header>
  <section><label>查找物料 <input type="search" placeholder="品名、货号或仓区"></label>
    <output></output></section>
  <div id="inventory" class="ag-theme-alpine"></div>`;

const items = [
  ['密封袋', 82, 11], ['玻璃杯', 36, 45], ['纸箱', 107, 16], ['标签纸', 55, 9],
  ['封箱带', 42, 32], ['收纳盒', 71, 23], ['托盘', 12, 52], ['保温袋', 49, 27]
];
const zones = ['东库', '西库', '南库', '北库'];
const rowData = Array.from({length: 160}, (_, i) => {
  const [name, stock, inbound] = items[i % items.length];
  const batch = Math.floor(i / items.length);
  return {
    sku: 'A-' + (1001 + i), name, zone: zones[batch % zones.length],
    stock: stock + batch, inbound: inbound + batch,
    total: stock + inbound + 2 * batch, bin: 'B-' + (300 + i)
  };
});

function view(orders) {
  const lines = {groupId: 'item', headerName: '物料', children: [
    {field: 'sku', headerName: '货号', pinned: 'left', width: 130},
    {field: 'name', headerName: '品名', pinned: 'left', columnGroupShow: 'open'}
  ]};
  const location = {groupId: 'location', headerName: '库位', children: [
    {field: 'zone', headerName: '仓区'}, {field: 'bin', headerName: '货架'}
  ]};
  const stock = {field: 'stock', headerName: '现货'};
  const schedule = {groupId: 'schedule', headerName: '到货安排', children: [
    stock, {field: 'inbound', headerName: '在途', columnGroupShow: 'open'},
    {field: 'total', headerName: '预计可用'}
  ]};
  const summary = {groupId: 'supply', headerName: '库存', children: [
    stock, {field: 'inbound', headerName: '在途', sort: null, columnGroupShow: 'open'},
    {field: 'total', headerName: '预计可用', columnGroupShow: 'open'}
  ]};
  return [lines, location, orders ? schedule : summary];
}

const grid = document.getElementById('inventory');
grid.options = {
  rowData, columnDefs: view(false), defaultColDef: {width: 148, sortable: true, resizable: true},
  getRowId: ({data}) => data.sku, cacheQuickFilter: true,
  onModelUpdated: ({api}) => {
    app.querySelector('output').value = api.getDisplayedRowCount() + ' 条记录';
  }
};
new Grid(grid, grid.options);

function switchView(orders) {
  grid.options.api.setColumnDefs(view(orders));
  app.querySelector('#summary').disabled = !orders;
  app.querySelector('#orders').disabled = orders;
}
app.querySelector('#summary').disabled = true;
app.querySelector('#summary').onclick = () => switchView(false);
app.querySelector('#orders').onclick = () => switchView(true);
app.querySelector('input').oninput = event => grid.options.api.setQuickFilter(event.target.value);
