import * as L from 'upstream/Leaflet.js';
import {mount} from '../../../toolbox/sample/ui.mjs';

// The map, renderer and peer overlay stay mounted while another route is removed.
let map;
mount(host=>{
  if (!map) {
    host.style.cssText='width:480px;height:300px;position:relative;overflow:hidden';
    map=L.map(host,{preferCanvas:true,attributionControl:false,zoomControl:false,zoomAnimation:false}).setView([0,0],4);
  }
  const layer=L.polyline([[-2,-2],[2,2]]).addTo(map);
  let n=0;
  return {
    subject:()=>layer,
    change(){
      const end=++n%2?3:2;
      layer.setLatLngs([[-2,-2],[end,2]]);
      return map.hasLayer(layer) && layer.getLatLngs()[1].lat===end && !!document.querySelector('canvas');
    },
    close(){ map.removeLayer(layer);return !map.hasLayer(layer); }
  };
});
