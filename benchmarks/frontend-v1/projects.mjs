import { join, resolve } from 'node:path';
import { read, root } from '../../toolbox/lib.mjs';

export const home=import.meta.dirname;
export const cache=join(root,'runs/toolbox-v1-inputs');
export const inputs=read(join(home,'inputs.json'));
const sources={
  MAP01:['src/ol','wheel.mjs'],
  MAP02:['src','canvas.mjs'],
  CH01:['src'],
  AV01:['src'],
  DAG01:['packages/x6/src',null,{'@antv/x6-common':'x6-common','@antv/x6-geometry':'x6-geometry'}],
  DAG02:['packages/pc/src',null,{'@antv/g6-core':'core','@antv/g6-element':'element','@antv/g6-plugin':'plugin'}]
};
export function upstream(id,side,dir=cache) {
  const entry=inputs.find(x=>x.id===id);
  const revision=entry[side],base=resolve(dir,revision);
  const [path,scenario,modules={}]=sources[id];
  const alias={upstream:join(base,path)};
  for (const [name,folder] of Object.entries(modules)) alias[name]=join(base,'packages',folder,'src');
  return {id,revision,scenario:scenario?join(home,scenario):join(root,'toolbox/sample/scenario.mjs'),
    app:{root:base,entry:join(home,'pages',id+'.js'),nodePaths:[join(dir,'deps/node_modules')],alias}};
}
