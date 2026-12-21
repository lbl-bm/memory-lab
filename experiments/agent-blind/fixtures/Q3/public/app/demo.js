import {TabulatorFull as Tabulator} from './tabulator/src/js/builds/esm.js';
import './tabulator/dist/css/tabulator.css';
import './style.css';

window.Tabulator = Tabulator;

document.querySelector('#app').innerHTML = `
  <h1>库存工作台</h1>
  <section>
    <h2>常用库存</h2>
    <div id="stock"></div>
  </section>
  <button id="open" disabled>预览到货单</button>
  <section id="panel" hidden>
    <header>
      <h2 id="title"></h2>
      <button id="close">关闭预览</button>
    </header>
    <div id="preview"></div>
  </section>`;

function createGrid(selector, data, expanded) {
  return new Tabulator(selector, {
    layout: 'fitColumns',
    dataTree: true,
    dataTreeStartExpanded: expanded,
    data,
    columns: [
      {title: '库位与物料', field: 'name', headerSort: false},
      {title: '数量（件）', field: 'count', headerSort: false, hozAlign: 'right'},
    ],
  });
}

createGrid('#stock', [
  {id: 1, name: '东仓', _children: [
    {id: 2, name: 'A 货架', _children: [{id: 3, name: '纸箱', count: 24}]},
  ]},
], true);

const preview = createGrid('#preview', [], false);
const open = document.querySelector('#open');
const panel = document.querySelector('#panel');
let number = 0;
preview.on('tableBuilt', () => { open.disabled = false; });

open.addEventListener('click', async () => {
  open.disabled = true;
  panel.hidden = false;
  document.querySelector('#title').textContent = '到货单 ' + ++number;
  await preview.setData([
    {id: 1, name: '西仓', _children: [
      {id: 2, name: 'B 货架', _children: [{id: 3, name: '标签纸', count: 50}]},
    ]},
  ]);
});

document.querySelector('#close').addEventListener('click', async () => {
  await preview.setData([]);
  panel.hidden = true;
  open.disabled = false;
});
