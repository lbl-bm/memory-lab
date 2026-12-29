import {Workbook} from './workbook.js';
import './demo.css';

document.querySelector('#app').innerHTML = `
  <header><h2>西区补货单</h2>
    <label>结算币种 <select id="currency"><option>CNY</option><option>USD</option></select></label>
    <button id="create">另拟报价</button>
    <button id="publish" disabled>存入比价单并关闭</button>
  </header>
  <p>金额满 100 元优惠 10%，美元按 0.14 换算。编辑件数后按回车或移出输入框确认。</p>
  <div class="panes">
    <section id="main"><h3>采购计划</h3></section>
    <section id="draft" hidden><h3></h3></section>
  </div>
  <h3>比价单</h3>
  <table><thead><tr><th>编号</th><th>各货号件数</th><th>对比上一份</th><th>应付</th><th>操作</th></tr></thead>
    <tbody id="archive"></tbody>
  </table>`;

const el = id => document.getElementById(id);
const panels = {main: el('main'), draft: el('draft'), archive: el('archive')};
const catalog = [
  {sku: 'C12', cents: 1250, units: 2},
  {sku: 'S70', cents: 700, units: 4},
  {sku: 'T04', cents: 425, units: 4}
];
const terms = {minimum: 10000, discount: 10, exchange: {CNY: 1, USD: 0.14}};
const workbook = new Workbook('west', panels, catalog, terms);
el('currency').onchange = event => workbook.convert(event.target.value);
el('create').onclick = () => {
  const revision = workbook.open();
  panels.draft.querySelector('h3').textContent = '报价 ' + revision;
  panels.draft.hidden = false;
  el('create').disabled = true;
  el('publish').disabled = false;
};
el('publish').onclick = async () => {
  el('publish').disabled = true;
  await workbook.publish();
  panels.draft.hidden = true;
  el('create').disabled = false;
};
globalThis.lab = {
  services() {
    const {views, revisions, pricing, publishing, comparison} = workbook;
    return new Map(Object.entries({workbook, views, revisions, pricing, publishing, comparison}));
  }
};
