import { PrintShop } from './print-shop.js';

function panel(id) {
  return '<section id="' + id + '">' +
    '<h3></h3><div class="area"></div><span class="cursor" hidden>▲</span>' +
    '<p>位置 <output class="point"></output>　参考线 <output class="guide"></output></p>' +
    '<button data-cmd="undo">撤销</button> <button data-cmd="redo">重做</button> ' +
    '<button data-cmd="center">复位</button>　<output class="counter"></output></section>';
}
document.querySelector('#app').innerHTML =
  '<style>body{font:15px system-ui;color:#233a43;background:#f3f5f6;margin:36px}' +
  'article{display:flex;gap:24px}section{background:white;padding:0 18px 16px}' +
  'button{padding:4px 10px}.cursor{position:fixed;color:#b03515;pointer-events:none}</style>' +
  '<h2>包装标签 · 套版</h2>' +
  '<p>选中限定标后用方向键移动。按 S 吸附到其他画布的参考线，Esc 取消选择。</p>' +
  '<p><button id="open">新打样</button> <button id="apply">套用到印版</button> ' +
  '<button id="close">关闭打样</button> <button id="repeat">重印上次样式</button> ' +
  '已存样式 <output id="saved">无</output></p>' +
  '<article>' + panel('press') + panel('proof') + '</article>';
const el = id => document.getElementById(id);
const shop = new PrintShop();
shop.formats.register('wrap', 360, 200, 24);
let serial = 0;
function open(id, title, color) {
  el(id).hidden = false;
  shop.open({
    id, title, panel: el(id), format: 'wrap', zoom: 1, margin: 12,
    shapes: [
      { id: 'lot', text: 'A7', origin: { u: 40, v: 140 }, w: 44, h: 28, color: '#60737c', movable: false },
      { id: 'badge', text: '限定', origin: { u: 168, v: 88 }, w: 56, h: 40, color, movable: true }
    ]
  });
}
function refresh() {
  const active = shop.desks.has('proof');
  el('open').disabled = active;
  el('apply').disabled = el('close').disabled = !active;
  el('repeat').disabled = !shop.plates.samples.has('wrap');
  el('proof').hidden = !active;
}
el('open').onclick = () => {
  open('proof', '打样 ' + (++serial), '#b74c31');
  refresh();
};
el('apply').onclick = () => {
  el('saved').textContent = shop.send('proof', 'press');
  refresh();
};
el('repeat').onclick = () => shop.repeat('press');
el('close').onclick = () => {
  shop.dismiss('proof');
  refresh();
};
open('press', '生产印版', '#006a63');
refresh();
globalThis.lab = { services: () => new Map(Object.entries(shop)) };
