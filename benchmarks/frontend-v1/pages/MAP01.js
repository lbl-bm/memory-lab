import Map from 'upstream/Map.js';
import View from 'upstream/View.js';
import MouseWheelZoom from 'upstream/interaction/MouseWheelZoom.js';
import {mount} from '../../../toolbox/sample/ui.mjs';

mount(host=>{
  host.style.cssText='width:400px;height:180px';
  const view=new View({center:[0,0],zoom:2});
  const interaction=new MouseWheelZoom({duration:0,constrainResolution:true});
  const map=new Map({target:host,view,interactions:[interaction],controls:[]});
  return {
    subject:()=>map,
    change(){
      view.setZoom(view.getZoom()===2?3:2);
      return view.getZoom()>=2 && !!host.querySelector('.ol-viewport') && interaction.getMap()===map;
    },
    close(){
      map.setTarget(null);
      return !map.getTarget() && !host.querySelector('.ol-viewport');
    }
  };
});
