import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { closeSync, openSync, writeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { findBrowser } from '../../src/config.mjs';

const out=resolve(process.argv[2]??'runs/dispatch-calibration');
const library=await readFile(resolve(process.argv[3]??'../memory-lab-registration-review/runs/review-assets/jquery-3.7.1.min.js'));
const plan=JSON.parse(await readFile(new URL('./plan.json',import.meta.url)));
assert.equal('sha256-'+createHash('sha256').update(library).digest('base64'),plan.library.integrity);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:await findBrowser(),headless:true,chromiumSandbox:true});
const result={jquery:'3.7.1',integrity:plan.library.integrity,browser:browser.version(),stages:[]};
try{
 const context=await browser.newContext({serviceWorkers:'block'});await context.route('**/*',r=>r.abort());
 const page=await context.newPage();await page.setContent('<html><body></body></html>');
 await page.addScriptTag({content:library.toString('utf8')+'\n//# sourceURL=jquery-3.7.1.js'});
 await page.evaluate(()=>{
   class Counter{count=0;run(){this.count++;}}
   const a=new Counter(),b=new Counter(),left=a.run.bind(a),right=b.run.bind(b);
   jQuery(document).on('calibrate.a',left).on('calibrate.b',right);
   globalThis.cal={a,b,left,right};
 });
 const cdp=await context.newCDPSession(page);await cdp.send('HeapProfiler.enable');
 for(const [i,expected] of [[0,[1,1]],[1,[0,1]],[2,[0,0]]]){
  if(i===1)await page.evaluate(()=>jQuery(document).off('calibrate.a',cal.left)&&undefined);
  if(i===2)await page.evaluate(()=>jQuery(document).off('calibrate.b',cal.right)&&undefined);
  const delta=await page.evaluate(()=>{const a=cal.a.count,b=cal.b.count;document.dispatchEvent(new Event('calibrate'));return [cal.a.count-a,cal.b.count-b]});
  assert.deepEqual(delta,expected);
  const file=join(out,'stage-'+i+'.heapsnapshot'),fd=openSync(file,'wx'),chunk=({chunk})=>writeSync(fd,chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk',chunk);
  try{await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});}
  finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
  const group='calibrate-stage';
  const get=async expression=>(await cdp.send('Runtime.evaluate',{expression,objectGroup:group})).result;
  const id=async obj=>obj?.objectId?Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:obj.objectId})).heapSnapshotObjectId):null;
  try{
   const root=await get('document'),owner=await id(root);
   const {node}=await cdp.send('DOM.describeNode',{objectId:root.objectId});
   const all=(await cdp.send('DOMDebugger.getEventListeners',{objectId:root.objectId,depth:1,pierce:false})).listeners;
   const native=all.filter(e=>e.type==='calibrate'&&e.backendNodeId===node.backendNodeId);
   const dispatch=await id(await get("jQuery._data(document,'handle')"));
   assert.equal(native.length,i===2?0:1);
   if(native.length)assert.equal(await id(native[0].originalHandler),dispatch);
   const n=(await get("(jQuery._data(document,'events')?.calibrate??[]).length")).value;
   assert.equal(n,2-i);
   const heap=JSON.parse(await readFile(file,'utf8')),m=heap.snapshot.meta,nf=m.node_fields,ef=m.edge_fields;
   const nodes=heap.nodes,edges=heap.edges,nt=nf.indexOf('type'),ni=nf.indexOf('id'),ec=nf.indexOf('edge_count'),en=ef.indexOf('name_or_index'),et=ef.indexOf('type'),to=ef.indexOf('to_node'),idx=new Map();
   for(let x=0,y=0;x<nodes.length;x+=nf.length){idx.set(nodes[x+ni],[x,y]);y+=nodes[x+ec]*ef.length;}
   function slots(src,kind,name){const [node,start]=idx.get(src);const found=[];
     for(let j=start;j<start+nodes[node+ec]*ef.length;j+=ef.length){
       const type=m.edge_types[et][edges[j+et]],k=type==='element'?edges[j+en]:heap.strings[edges[j+en]];
       if(type===kind&&(name===undefined||k===name))found.push([k,nodes[edges[j+to]+ni]]);
     }return found;
   }
   const one=(src,kind,name)=>{const arr=slots(src,kind,name);assert.equal(arr.length,1);return arr[0][1];};
   const paths=[];
   if(n){
    const store=await id(await get('jQuery._data(document)')),events=await id(await get("jQuery._data(document,'events')")),array=await id(await get("jQuery._data(document,'events').calibrate"));
    const expando=slots(owner,'property').filter(([,dest])=>dest===store);assert.equal(expando.length,1);
    assert.equal(one(store,'property','handle'),dispatch);assert.equal(one(store,'property','events'),events);assert.equal(one(events,'property','calibrate'),array);
    for(let j=0;j<n;j++){
      const which=(i===1||j===1)?'b':'a',cb=await id(await get(which==='b'?'cal.right':'cal.left')),receiver=await id(await get('cal.'+which));
      const rec=one(array,'element',j);assert.equal(one(rec,'property','handler'),cb);assert.equal(one(cb,'internal','bound_this'),receiver);
      paths.push({owner,privateStore:store,dispatcher:dispatch,events,array,record:rec,applicationCallback:cb,receiver});
    }
   }
   result.stages.push({stage:i,response:delta,nativeCount:native.length,dispatcher:dispatch,applicationCount:n,paths,heapSha256:createHash('sha256').update(await readFile(file)).digest('hex')});
  } finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});}
 }
 assert.equal(result.stages[0].dispatcher,result.stages[1].dispatcher);
 assert.equal(result.stages[0].paths[1].applicationCallback,result.stages[1].paths[0].applicationCallback);
 await writeFile(join(out,'calibration.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(result.stages.map(s=>[s.response,s.nativeCount,s.applicationCount]));
}finally{await browser.close();}
