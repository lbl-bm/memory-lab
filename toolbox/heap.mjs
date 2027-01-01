import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openSync, closeSync, writeSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { hash } from '../src/config.mjs';
import { offline } from '../experiments/memlab-route/offline.mjs';
import { route, joins } from '../experiments/memlab-route/evidence.mjs';
import { digest, ms, read, save } from './lib.mjs';
import { withSites } from './mechanism.mjs';
import { exits } from './retention.mjs';
import { attachResponsibilities } from './responsibility.mjs';

// Bounded CDP stream, matching the 256 MiB limit of the frozen runner.
// Partial files live in this invocation's own scratch directory.
export async function take(cdp,dir,phase) {
  const disk=statfsSync(dir);
  assert(disk.bavail*disk.bsize>2*1024**3,'Less than 2 GiB free');
  const start=performance.now(),path=join(dir,phase+'.heapsnapshot');
  const sha=createHash('sha256'),fd=openSync(path,'wx');
  let bytes=0,failed;
  const sink=({chunk})=>{
    if (failed) return;
    try {
      const buf=Buffer.from(chunk);
      bytes+=buf.length;
      assert(bytes<=256*1024**2,'Heap snapshot exceeded 256 MiB');
      for (let at=0;at<buf.length;) {
        const n=writeSync(fd,buf,at);
        assert(n>0); at+=n;
      }
      sha.update(buf);
    } catch(err) { failed=err; }
  };
  cdp.on('HeapProfiler.addHeapSnapshotChunk',sink);
  try { await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false}); }
  finally { cdp.off('HeapProfiler.addHeapSnapshotChunk',sink); closeSync(fd); }
  if (failed) throw failed;
  assert(bytes && statSync(path).size===bytes);
  return {phase,ms:ms(start),bytes,sha256:sha.digest('hex')};
}

// Only after the heap and the one final weak read. The table holds WeakRefs,
// never their subjects. Object numbers do not cross sessions.
export async function bridge(cdp,meta,url,app) {
  const objectGroup='memory-lab-terminal';
  async function lookup(expression) {
    const r=await cdp.send('Runtime.evaluate',{expression,objectGroup,silent:true});
    assert(!r.exceptionDetails && r.result.objectId);
    return r.result.objectId;
  }
  async function heapId(objectId) {
    const n=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId})).heapSnapshotObjectId);
    return Number.isSafeInteger(n)&&n>0?n:null;
  }
  try {
    meta.table=await heapId(await lookup('globalThis.__mlRouteRefs'));
    assert(meta.table);
    // This audit runs after the terminal snapshot and the single weak read.
    // It cannot supply a target, keep an object alive, or wrap a listener.
    const ledger=meta.finalListeners={rows:[],limited:false};
    for(const target of ['document','window']){
      try{
        const objectId=await lookup(target);
        const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId,depth:1});
        if(listeners.length>80)ledger.limited=true;
        for(const l of listeners.slice(0,80)){
          const id=l.handler?.objectId;
          if(!id||!/^[\w:-]{1,64}$/.test(l.type)){ledger.limited=true;continue;}
          const callback=await heapId(id);
          if(callback)ledger.rows.push({target,callback,event:l.type,capture:l.useCapture});
          else ledger.limited=true;
        }
      }catch{ledger.limited=true;}
    }
    if (meta.native) {
      const keys=[...new Set(meta.native.resources.flatMap(r=>[r.callbackId,r.wrapperId]).filter(Boolean))];
      assert(keys.length<=160);
      const objectId=await lookup('globalThis.__mlSession.resolve('+JSON.stringify(keys)+')');
      const {result}=await cdp.send('Runtime.getProperties',{objectId,ownProperties:true});
      meta.nativeIds={};
      for (const [i,key] of keys.entries()) {
        const id=result.find(p=>p.name===String(i))?.value?.objectId;
        meta.nativeIds[key]=id?await heapId(id):null;
      }
    }
  } finally { await cdp.send('Runtime.releaseObjectGroup',{objectGroup}); }
  if (!app) return;
  const ids=[];
  const collect=s=>{if(s.url===url+'app.js')ids.push(s.scriptId);};
  cdp.on('Debugger.scriptParsed',collect);
  try {
    await cdp.send('Debugger.enable');
    assert.equal(ids.length,1,'Expected one application script');
    const {scriptSource}=await cdp.send('Debugger.getScriptSource',{scriptId:ids[0]});
    assert.equal(hash(scriptSource),app.hash,'Unexpected running code');
    meta.scriptId=ids[0];
  } finally {
    cdp.off('Debugger.scriptParsed',collect);
    await cdp.send('Debugger.disable');
  }
}

export function trace(q,slot,meta,app) {
  const row=q.slots[slot];
  if (!row.id) return {status:'collected'};
  if (!route(row)) return {status:'insufficient-evidence',reason:row.weak?'weak-link':
    row.conditional?'conditional-link':'no-complete-path',id:row.id};
  const lookup=id=>{
    const pos=q.nodes[id]?.definition;
    return pos&&meta.scriptId===pos.scriptId?app?.definition(pos):null;
  };
  const path=row.path.map(p=>{
    const {name,type}=q.nodes[p.id];
    return {id:p.id,type,name:name.split(' / http')[0],to:p.to,definition:lookup(p.id)??undefined};
  });
  const registrations=joins(row,meta);
  const search=row.search&&{...row.search,alternatives:row.search.alternatives?.map(({registrations,...item})=>
    withSites(item,lookup,registrations,app?.sites))};
  return {status:'observed-path',id:row.id,path,registrations,search};
}

export function analyze(dir,key,meta,end,app) {
  const base=join(dir,'sidecars',key);
  meta.searchSlots=exits(end).filter(r=>r.alive&&r.expectation!=='retain').slice(0,12).map(r=>r.slot);
  save(join(base,'capture.json'),meta);
  const {detection,query}=offline(dir,key);
  assert.equal(detection.status,'ok','MemLab analysis failed');
  assert(!detection.displayError,'Invalid MemLab display');
  assert.equal(query.status,'ok','Heap query failed');
  const load=(file,expected)=>{
    const name=join(base,file);
    assert.equal(digest(name),expected);
    return read(name);
  };
  const display=load('display.json',detection.displayHash);
  const q=load('query.json',query.digest);
  assert.equal(q.slots.length,end.alive.length);
  const paths=q.slots.map((s,i)=>{
    assert.equal(s.slot,i);
    assert.equal(!!s.id,end.alive[i],'Weak-reference and heap observations disagree');
    const shown=s.id?display.filter(g=>g.some(p=>p.id===s.id)):[];
    return {...trace(q,i,meta,app),displayed:shown.length>0,endpoint:shown.some(g=>g.at(-1).id===s.id)};
  });
  attachResponsibilities(paths,meta.finalListeners,app?.base);
  return {engine:'memlab',version:'2.0.6',defaultGroups:display.length,
    defaultMs:detection.ms,queryMs:query.ms,searchMs:q.searchMs??0,
    peakKiB:Math.max(detection.maxRssKiB,query.maxRssKiB),paths};
}
