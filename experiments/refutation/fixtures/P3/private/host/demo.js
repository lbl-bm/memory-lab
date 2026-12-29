import './demo.css';
import {Rack} from './rack.js';
import {WaveBank} from './waves.js';
import {EditLog} from './edits.js';
import {Presets} from './presets.js';
import {Transport} from './transport.js';

document.querySelector('#app').innerHTML=`
  <h1>港湾录音 · 波形工作台</h1>
  <p>点击任意波形可同步定位。对照轨从主轨当前设置开始。</p>
  <nav>
    <button id="open">新建对照轨</button>
    <button id="save" disabled>保存方案并收起</button>
    <button id="home">回到起点</button>
  </nav>
  <div id="stage"></div>
  <h2>最近方案</h2>
  <p>点击缩略图将增益与淡出应用到主轨。最多保存最近六份。</p>
  <div id="shelf"></div>`;
const el=id=>document.getElementById(id);
const services={waves:new WaveBank(),transport:new Transport(),edits:new EditLog(),presets:new Presets()};
const rack=new Rack(el('stage'),el('shelf'),services);
el('home').onclick=()=>services.transport.seek(0);
el('open').onclick=()=>{
  el('open').disabled=true;
  rack.compare();
  el('save').disabled=false;
};
el('save').onclick=async()=>{
  el('save').disabled=true;
  await rack.save();
  el('open').disabled=false;
};
globalThis.lab={services:()=>new Map(Object.entries({...services,rack}))};
