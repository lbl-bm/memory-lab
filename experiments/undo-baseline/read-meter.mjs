// Read-only measurement in isolated analysis processes. Never retain heap bytes.
// Native candidates reads buffers. MemLab streams with independent file descriptors.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { basename,dirname,resolve } from 'node:path';
const root=resolve('input');
const selected=p=>typeof p==='string' && dirname(resolve(p))===root && /^s\d+\.heapsnapshot$/.test(basename(p));
const emit=(path,bytes,h)=>fs.appendFileSync('reads.jsonl',JSON.stringify({file:basename(path),bytes,sha256:h.digest('hex')})+'\n');
const original=fs.promises.readFile;
fs.promises.readFile=async function(path,...args) {
  const v=await original.call(this,path,...args);
  if(selected(path)) emit(path,Buffer.byteLength(v),createHash('sha256').update(v));
  return v;
};
const handles=new Map();
const open=fs.openSync, read=fs.read;
fs.openSync=function(path,...args){
  const fd=open.call(this,path,...args);
  handles.delete(fd);
  if(selected(path)) handles.set(fd,{path,at:0,length:fs.fstatSync(fd).size,hash:createHash('sha256')});
  return fd;
};
fs.read=function(fd,buffer,offset,length,position,cb){
  const item=handles.get(fd);
  if (!item || typeof cb!=='function') return read.apply(this,arguments);
  return read.call(this,fd,buffer,offset,length,position,function(error,n,data) {
    if (!error && n>0 && position===item.at) {
      item.hash.update(data.subarray(offset,offset+n));
      item.at+=n;
      if (item.at===item.length) {handles.delete(fd);emit(item.path,item.at,item.hash);}
    } else handles.delete(fd);
    return cb.apply(this,arguments);
  });
};
syncBuiltinESMExports();
// MemLab can finish a typed-array scan before EOF. Keep the exact prefix
// digest as a separate record. Never promote it to a full-file read.
const close=fs.close;
fs.close=function(fd,...args){
  const item=handles.get(fd);
  if(item && item.at>0) emit(item.path,item.at,item.hash);
  handles.delete(fd);
  return close.call(this,fd,...args);
};
