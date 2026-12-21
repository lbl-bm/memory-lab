import Konva from './src/index.ts';
import './style.css';

const days = ['一', '二', '三', '四', '五', '六', '日'];
const periods = ['早间', '午间', '下午', '晚间'];
const weeks = [
  {name: '上周', values: [
    [32, 58, 49, 42, 53, 24, 19],
    [52, 69, 64, 61, 74, 78, 82],
    [17, 20, 36, 39, 50, 92, 75],
    [50, 53, 41, 69, 91, 87, 55]
  ]},
  {name: '本周', values: [
    [68, 60, 50, 64, 73, 30, 20],
    [55, 81, 72, 59, 45, 86, 88],
    [14, 31, 27, 46, 39, 79, 93],
    [48, 62, 74, 79, 95, 90, 69]
  ]}
];
const width = 420, height = 176;
const colors = ['#e1f3ef', '#aaddd1', '#65bfad', '#259281', '#10615b'];

function heatmap(values) {
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext('2d');
  values.forEach((row, y) => row.forEach((v, x) => {
    ctx.fillStyle = colors[Math.floor(v / 20)];
    ctx.fillRect(x * 60 + 2, y * 44 + 2, 56, 40);
  }));
  return sheet;
}

const sheets = weeks.map(week => heatmap(week.values));
const app = document.querySelector('#app');
app.innerHTML = `
  <header><div><small>门店分析 / 中心店</small><h1>客流热力图</h1></div>
  <button id="open">对照查看</button><button id="close" hidden>关闭对照</button></header>
  <p>颜色越深，客流越多。点击任意色块查看人数。</p>
  <div id="panels"></div>
`;

function createPanel(id, heading, week) {
  const panel = document.createElement('section');
  panel.innerHTML = `
    <header><h2>${heading} · <span></span></h2><button>切换周次</button></header>
    <div class="week">${days.map(day => '<b>周' + day + '</b>').join('')}</div>
    <div class="plot">
      <div class="axis">${periods.map(period => '<b>' + period + '</b>').join('')}</div>
      <div id="${id}"></div>
    </div>
    <output>请选择时段</output>
  `;
  document.querySelector('#panels').append(panel);
  const title = panel.querySelector('span');
  const readout = panel.querySelector('output');
  title.textContent = weeks[week].name;
  const stage = new Konva.Stage({container: id, width, height});
  const layer = new Konva.Layer();
  const grid = new Konva.Image({image: sheets[week]});
  const focus = new Konva.Rect({
    width: 56, height: 40, stroke: '#162545', strokeWidth: 3, listening: false, visible: false
  });
  layer.add(grid, focus);
  stage.add(layer);
  grid.on('click', () => {
    const {x, y} = stage.getPointerPosition();
    const col = Math.floor(x / 60), row = Math.floor(y / 44);
    focus.position({x: col * 60 + 2, y: row * 44 + 2});
    focus.show();
    readout.textContent = `周${days[col]}${periods[row]} · ${weeks[week].values[row][col]} 人`;
  });
  panel.querySelector('button').onclick = () => {
    week = 1 - week;
    grid.image(sheets[week]);
    focus.hide();
    title.textContent = weeks[week].name;
    readout.textContent = '请选择时段';
    layer.draw();
  };
  return () => {
    stage.destroy();
    panel.remove();
  };
}

createPanel('overview', '概览', 1);
const open = document.querySelector('#open');
const close = document.querySelector('#close');
let closePanel;
open.onclick = () => {
  closePanel = createPanel('compare', '对照', 0);
  open.hidden = true;
  close.hidden = false;
};
close.onclick = () => {
  closePanel();
  closePanel = null;
  open.hidden = false;
  close.hidden = true;
};
