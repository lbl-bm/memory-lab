import {Graph} from 'upstream/index.ts';
import {mount} from '../../../toolbox/sample/ui.mjs';

mount(host=>{
  const graph=new Graph({container:host,width:360,height:160,async:false});
  const node=graph.addNode({x:22,y:15,width:82,height:36,label:'A'});
  return {
    subject:()=>graph.view,
    change(){
      const x=node.position().x+6;
      node.position(x,15);
      return node.position().x===x && graph.getNodes().length===1 && !!host.querySelector('svg');
    },
    close(){
      graph.dispose();
      return host.isConnected && !host.querySelector('svg');
    }
  };
});
