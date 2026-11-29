import Map from './src/ol/Map.js';
import View from './src/ol/View.js';
import MouseWheelZoom from './src/ol/interaction/MouseWheelZoom.js';

let map;
const target = document.querySelector('#map');
document.querySelector('#open').onclick = () => {
  if (map) throw Error('already open');
  map = new Map({target, view: new View({center:[0, 0], zoom:2}), interactions:[new MouseWheelZoom()], controls:[]});
  document.querySelector('#status').textContent = 'Open';
};
globalThis.readDemoZoom = () => map?.getView().getZoom();
document.querySelector('#close').onclick = () => {
  map.setTarget(null);
  map = undefined;
  document.querySelector('#status').textContent = 'Closed';
};
