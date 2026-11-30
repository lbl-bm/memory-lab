import {createHash,randomUUID} from 'node:crypto';
const bytes=v=>Buffer.byteLength(JSON.stringify(v)??'','utf8');
const digest=v=>createHash('sha256').update(v).digest('hex');
export const probeLimit=32;
import {admissiblePage,unavailable} from './observation-capability.mjs';
export function measuredSession(session,kind){
 const work={kind,calls:0,responses:0,requestBytes:0,responseBytes:0,responseRows:0,listenerRows:0,enumerationRows:0,eventBytes:0,events:0,byMethod:{}};
 const start=performance.now();
 async function send(method,params={}){
  if(kind==='reference'&&(/^(HeapProfiler|Memory)\./.test(method)||method==='Runtime.queryObjects'))throw Error('Reference-wide inspection forbidden');
  const m=work.byMethod[method]??={calls:0,responses:0,requestBytes:0,responseBytes:0,responseRows:0,ms:0};
  const req=bytes({method,params});m.calls++;work.calls++;m.requestBytes+=req;work.requestBytes+=req;
  const t=performance.now();let v;
  try{v=await session.send(method,params);return v;}
  catch(e){v={error:e.message};throw e;}
  finally{const n=bytes(v),rows=Array.isArray(v?.listeners)?v.listeners.length:Array.isArray(v?.processInfo)?v.processInfo.length:1;
   m.responses++;m.responseBytes+=n;m.responseRows+=rows;m.ms+=performance.now()-t;
   work.responses++;work.responseBytes+=n;work.responseRows+=rows;
   if(Array.isArray(v?.listeners))work.listenerRows+=v.listeners.length;}
 }
 function record(name,value){work.events++;work.eventBytes+=bytes({method:name,params:value});}
 const handles=new Map();
 for(const event of ['Debugger.scriptParsed','Debugger.scriptFailedToParse','Runtime.executionContextCreated','Runtime.executionContextDestroyed','HeapProfiler.addHeapSnapshotChunk','HeapProfiler.reportHeapSnapshotProgress']){
  const fn=v=>record(event,v);handles.set(event,fn);session.on(event,fn);
 }
 return {send,on:(...v)=>session.on(...v),off:(...v)=>session.off(...v),work,finish:()=>({...work,elapsedMs:Math.round(performance.now()-start),nodePeakKiB:process.resourceUsage().maxRSS}),
  close:()=>{for(const [e,fn] of handles)session.off(e,fn);}};
}
export async function localProbe(cdp,scopes,sources,lookups={},provider=null){
 const scripts=new Map(),cached=new Map(),epoch=randomUUID();
 cdp.on('Debugger.scriptParsed',p=>scripts.set(p.scriptId,p));
 await cdp.send('Debugger.enable');
 const binding={epoch,isolate:(await cdp.send('Runtime.getIsolateId')).id,target:(await cdp.send('Target.getTargetInfo')).targetInfo.targetId};
 const version=await cdp.send('Browser.getVersion');binding.profile={product:version.product,jsVersion:version.jsVersion,revision:version.revision};
 async function getSite(item){
  if(!cached.has(item.scriptId)){
   const s=scripts.get(item.scriptId),expected=sources.find(v=>v.url===s?.url);let val=null;
   if(expected&&s?.hash===expected.sha256)val=expected.sha256;
   else if(expected&&Number.isSafeInteger(s?.length)&&s.length<=300000){
    const actual=await cdp.send('Debugger.getScriptSource',{scriptId:item.scriptId});if(digest(actual.scriptSource)===expected.sha256)val=expected.sha256;
   }
   cached.set(item.scriptId,val);
  }
  const sha256=cached.get(item.scriptId);
  return sha256&&Number.isInteger(item.lineNumber)&&item.lineNumber>=0&&Number.isInteger(item.columnNumber)&&item.columnNumber>=0?
   {sha256,line:item.lineNumber,column:item.columnNumber}:null;
 }
 async function sample(scope){
  const omitted=reason=>({scope,owner:null,complete:false,count:null,rows:[],reason});
  if(!provider||provider.reason())return omitted(provider?.reason()??unavailable);
  const group='local-scope-'+randomUUID();
  const node=lookups[scope]?.node??(scope==='document'?'document':'document.querySelector('+JSON.stringify(scope)+')');
  const unique=lookups[scope]?.count??(scope==='document'?'1':'document.querySelectorAll('+JSON.stringify(scope)+').length');
  try{
   const resolved=await cdp.send('Runtime.evaluate',{expression:'('+unique+'===1)?('+node+'):null',objectGroup:group,silent:true});
   if(resolved.exceptionDetails||!resolved.result.objectId)throw Error('missing-or-duplicate-public-owner');
   const objectId=resolved.result.objectId,description=await cdp.send('DOM.describeNode',{objectId,depth:0});
   const owner=description.node.backendNodeId;if(!Number.isSafeInteger(owner)||owner<=0)throw Error('invalid-owner');
   const proof=await provider.inspect(cdp,owner,node,group);
   if(!proof.ok)return {...omitted(proof.reason),owner};
   const n=proof.keys.length;
   cdp.work.enumerationRows+=n;
   const r=await cdp.send('DOMDebugger.getEventListeners',{objectId,depth:1,pierce:false});
   if(r.listeners.some(v=>v.backendNodeId!==owner)||
      !admissiblePage(proof,owner,r.listeners.map(v=>({type:v.type,capture:v.useCapture})),proof.token))
     return {scope,owner,complete:false,count:null,reason:'independent-owner-census-disagrees',rows:[]};
   const rows=[];
   for(const l of r.listeners){
    if(!l.originalHandler?.objectId||typeof l.useCapture!=='boolean'||typeof l.once!=='boolean'||typeof l.passive!=='boolean')
     return {scope,owner,complete:false,reason:'incomplete-listener-metadata',count:n,rows:[]};
    rows.push({type:l.type,capture:l.useCapture,once:l.once,passive:l.passive,site:await getSite(l)});
   }
   rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
   return {scope,owner,complete:true,count:n,rows,observation:proof};
  }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});}
 }
 async function stage(phase,cycle){
  const owners=[];for(const scope of scopes)owners.push(await sample(scope));return {phase,cycle,owners};
 }
 return {binding,stage};
}
