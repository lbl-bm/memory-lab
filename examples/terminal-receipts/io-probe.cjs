'use strict';
// Test-only preload. Count real file reads, decoded records and process peaks.
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path');
const {syncBuiltinESMExports}=require('node:module');
const dir=process.env.MEMLAB_R17_IO_DIR;
const totals={heapReads:0,heapBytes:0,terminalReads:0,terminalBytes:0,heapParses:0,decodedNodes:0,decodedEdges:0};
function count(name,data){
  const p=String(name);if(!p.endsWith('.heapsnapshot')&&!p.endsWith('terminal.json'))return;
  const k=p.endsWith('.heapsnapshot')?'heap':'terminal';totals[k+'Reads']++;totals[k+'Bytes']+=Buffer.byteLength(data);
}
const readSync=fs.readFileSync,readAsync=fsp.readFile;
fs.readFileSync=function(...args){const v=readSync.apply(this,args);count(args[0],v);return v;};
fsp.readFile=async function(...args){const v=await readAsync.apply(this,args);count(args[0],v);return v;};
syncBuiltinESMExports();
const parse=JSON.parse;JSON.parse=function(...args){const v=parse.apply(this,args);
  if(v?.snapshot?.meta&&Array.isArray(v.nodes)&&Array.isArray(v.edges)){totals.heapParses++;totals.decodedNodes+=v.snapshot.node_count;totals.decodedEdges+=v.snapshot.edge_count;}
  return v;
};
process.once('exit',()=>fs.writeFileSync(path.join(dir,'io-'+process.pid+'.json'),JSON.stringify(totals),{flag:'wx'}));
