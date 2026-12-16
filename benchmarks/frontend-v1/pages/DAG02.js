import Graph from 'upstream/graph/graph.ts';
import 'upstream/element';
import 'upstream/behavior';
import {mount} from '../../../toolbox/sample/ui.mjs';

mount(host=>{
  const graph=new Graph({container:host,width:360,height:160,animate:false,modes:{default:['drag-canvas']}});
  graph.data({nodes:[{id:'A',x:50,y:50},{id:'B',x:150,y:60}],edges:[{source:'A',target:'B'}]});
  graph.render();
  return {
    subject:()=>graph.get('modeController').currentBehaves[0],
    change(){
      const node=graph.findById('A'),x=node.getModel().x+4;
      graph.updateItem(node,{x});
      return node.getModel().x===x && graph.getEdges().length===1 && !!host.querySelector('canvas');
    },
    close(){
      graph.destroy();
      return graph.destroyed && !host.querySelector('canvas');
    }
  };
});
