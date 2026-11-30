import {createHash} from 'node:crypto';
import {openSync,closeSync,writeSync} from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {admissiblePage,unavailable} from '../../src/observation-capability.mjs';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const save = (path,data) => writeFile(path,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const scopeExpression = s => s==='document'?'document':'document.querySelector('+JSON.stringify(s)+')';
export async function heapId(cdp,expression){
  const group='transient-reader';
  try{
    const {result}=await cdp.send('Runtime.evaluate',{expression,objectGroup:group});
    if(!result.objectId)throw Error('Observation has no object handle');
    const id=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:result.objectId})).heapSnapshotObjectId);
    if(!Number.isSafeInteger(id)||id<=0)throw Error('Heap identity unavailable');
    return id;
  }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});}
}
export async function collector(cdp,scopeKeys,allowed,lookups={},provider=null,{streamDigest=false,primeEveryStage=true}={}){
  const scripts=new Map();
  async function id(handle,label,required=true){
    const n=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:handle})).heapSnapshotObjectId);
    if(!Number.isSafeInteger(n)||n<=0){if(!required)return null;throw Error('Unassigned heap identity for '+label);}
    return n;
  }
  async function site(item){
    if(!scripts.has(item.scriptId)){
      try{const {scriptSource}=await cdp.send('Debugger.getScriptSource',{scriptId:item.scriptId});scripts.set(item.scriptId,sha(scriptSource));}
      catch{scripts.set(item.scriptId,null);}
    }
    const digest=scripts.get(item.scriptId);
    return allowed.includes(digest)&&Number.isSafeInteger(item.lineNumber)&&Number.isSafeInteger(item.columnNumber)?
      {sha256:digest,line:item.lineNumber,column:item.columnNumber}:null;
  }
  async function inventory(){
    const roots=[],group='transient-registration-inventory';
    try{
      for(const scope of scopeKeys){
        if(scope!=='document'){
          const n=await cdp.send('Runtime.evaluate',{expression:lookups[scope]?.count??('document.querySelectorAll('+JSON.stringify(scope)+').length'),returnByValue:true});
          if(n.result.value!==1)throw Error('Nonunique public event owner');
        }
        const {result}=await cdp.send('Runtime.evaluate',{expression:lookups[scope]?.node??scopeExpression(scope),objectGroup:group});
        const {node}=await cdp.send('DOM.describeNode',{objectId:result.objectId,depth:0});
        const owner=node.backendNodeId;
        const proof=provider?await provider.inspect(cdp,owner,lookups[scope]?.node??scopeExpression(scope),group):{ok:false,reason:unavailable};
        const rootId=await id(result.objectId,scope,proof.ok);
        if(!proof.ok){roots.push({rootId,backendNodeId:owner,entries:null,reason:proof.reason,
          ...(rootId===null?{rootReason:'no-observed-heap-identity'}:{})});continue;}
        const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId,depth:1,pierce:false});
        if(listeners.some(l=>l.backendNodeId!==owner)||
           !admissiblePage(proof,owner,listeners.map(l=>({type:l.type,capture:l.useCapture})),proof.token)){
          roots.push({rootId,backendNodeId:owner,entries:null,reason:'independent-owner-census-disagrees'});continue;
        }
        const entries=[];
        for(const item of listeners)if(item.backendNodeId===node.backendNodeId){
          const handlerId=await id(item.originalHandler?.objectId,scope+'/'+item.type);
          entries.push({type:item.type,capture:item.useCapture,handlerId,site:await site(item)});
        }
        entries.sort((a,b)=>a.handlerId-b.handlerId||a.type.localeCompare(b.type)||Number(a.capture)-Number(b.capture));
        roots.push({rootId,backendNodeId:owner,entries,observation:proof});
      }
      return roots;
    }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});}
  }
  return async function snapshot(folder,phase,cycle){
    await cdp.send('HeapProfiler.collectGarbage');
    if(primeEveryStage||phase==='baseline'||phase==='ready')await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
    const before=await inventory();
    const path=phase+'-'+cycle+'.heapsnapshot',fd=openSync(join(folder,path),'wx');
    const streamHash=streamDigest?createHash('sha256'):null;
    const chunk=({chunk})=>{writeSync(fd,chunk);streamHash?.update(chunk);};
    cdp.on('HeapProfiler.addHeapSnapshotChunk',chunk);
    try{await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});}
    finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',chunk);closeSync(fd);}
    const after=await inventory();
    return {phase,cycle,path,snapshotSha256:streamHash?streamHash.digest('hex'):sha(await readFile(join(folder,path))),before,after};
  };
}
