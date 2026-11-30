// All observation handles are transient CDP object groups. Only primitive IDs,
// states, source digests and timing leave a group. Never await an observed promise.
export function sessionReader(browserCDP, cdp) {
  return async () => {
    const [processes,isolate,target,frame]=await Promise.all([
      browserCDP.send('SystemInfo.getProcessInfo'),cdp.send('Runtime.getIsolateId'),
      cdp.send('Target.getTargetInfo'),cdp.send('Page.getFrameTree')]);
    const main=processes.processInfo.find(p=>p.type.toLowerCase()==='browser');
    if(!main?.id||!isolate.id||!target.targetInfo.targetId||!frame.frameTree.frame.loaderId)throw Error('Incomplete process attachment');
    return {browserPid:main.id,isolateId:isolate.id,targetId:target.targetInfo.targetId,loaderId:frame.frameTree.frame.loaderId};
  };
}
export function collection(cdp, readSession, epochId, sourceSha256) {
  let serial=0,order=0,open=0;
  const cost={rpc:0,activeMs:0,maxOpenGroups:0,actionMs:0};
  const evidence={version:1,authority:'caller-observed-disposal-return',epochId,session:null,frames:[],calls:[]};
  let enrolled=[];
  async function group(fn,measure=true){
    const name='cleanup-observation-'+(++serial),start=performance.now();open++;
    cost.maxOpenGroups=Math.max(cost.maxOpenGroups,open);
    const send=(method,params)=>{if(measure)cost.rpc++;return cdp.send(method,params);};
    const evaluate=async expression=>(await send('Runtime.evaluate',{expression,objectGroup:name})).result;
    async function call(on,body,args=[]){
      const r=await send('Runtime.callFunctionOn',{objectId:on.objectId,functionDeclaration:body,arguments:args,objectGroup:name});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result;
    }
    async function id(value){
      if(!value?.objectId)return null;
      const n=Number((await send('HeapProfiler.getHeapObjectId',{objectId:value.objectId})).heapSnapshotObjectId);
      return Number.isSafeInteger(n)&&n>0?n:null;
    }
    async function find(id){
      try{return (await send('HeapProfiler.getObjectByHeapObjectId',{objectId:String(id),objectGroup:name})).result;}
      catch(e){if(!/not available|not found|cannot find|could not find|not a valid/i.test(e.message))throw e;return null;}
    }
    async function state(promise){
      if(promise?.subtype!=='promise')return null;
      const r=await send('Runtime.getProperties',{objectId:promise.objectId,ownProperties:true});
      return r.internalProperties?.find(p=>p.name==='[[PromiseState]]')?.value?.value??null;
    }
    try{return await fn({evaluate,call,id,find,state});}
    finally{try{await send('Runtime.releaseObjectGroup',{objectGroup:name});}finally{open--;if(measure)cost.activeMs+=performance.now()-start;}}
  }
  async function stamp(){
    const t=performance.now();const session=await readSession();cost.rpc+=4;cost.activeMs+=performance.now()-t;
    if(!evidence.session)evidence.session=session;
    if(JSON.stringify(session)!==JSON.stringify(evidence.session))throw Error('Process or document changed');
    return {order:++order,session};
  }
  return {cost,evidence,assertNoHandles(){if(open)throw Error('Observation handles overlap a measured snapshot');},
    async enroll(keys){
      enrolled=await group(async ({evaluate,id})=>Promise.all(keys.map(async key=>({key,scopeId:await id(await evaluate('app.lookup('+Number(key)+')'))}))));
      if(enrolled.some(r=>r.scopeId===null))throw Error('Scope enrollment has no snapshot identity');
    },
    async sample(){
      const binding=await stamp();
      const scopes=await group(async ({find,id,call,state})=>Promise.all(enrolled.map(async ({scopeId})=>{
        const scope=await find(scopeId);
        if(!scope)return {scopeId,promiseId:null,methodId:null,state:'scope-unavailable'};
        const method=await call(scope,'function(){return this.dispose}'),promise=await call(scope,'function(){return this.finished}');
        return {scopeId,promiseId:await id(promise),methodId:await id(method),state:await state(promise)};
      })));
      return {...binding,scopes};
    },
    async invoke(pre){
      for(const {scopeId} of enrolled){
        const start=performance.now(),binding=await stamp();
        const receipt=await group(async ({find,call,id,state})=>{
          const scope=await find(scopeId),fn=await call(scope,'function(){return this.dispose}');
          const existing=await call(scope,'function(){return this.finished}'),pending=await state(existing);
          // Invoke this particular function on this particular scope. Application
          // code owns any continuation; the collector only reads its return.
          const returned=await call(fn,'function(owner){return this.call(owner)}',[{objectId:scope.objectId}]);
          return {scopeId,methodId:await id(fn),priorPromiseId:await id(existing),priorState:pending,returnedPromiseId:await id(returned)};
        });
        evidence.calls.push({...binding,...receipt,sourceSha256,beforeSha256:pre.snapshotSha256});
        cost.actionMs+=performance.now()-start;
      }
    },
    async oracleIds(n){return group(async ({evaluate,id})=>Promise.all(Array.from({length:n},async (_,i)=>id(await evaluate('app.label('+i+')')))),false);},
    async ledger(list){return group(async ({evaluate,call,id})=>{
      const out=[];
      for(const [index,r] of list.entries()){
        if(r.key>2)continue;
        const rec=await evaluate('app.record('+index+')'),data=await call(rec,'function(){return this.data}');
        const fn=await call(rec,'function(){return this.handler}'),done=await call(data,'function(){return this.finished}');
        out.push({...r,recordId:await id(rec),handlerId:await id(fn),scopeId:await id(data),promiseId:await id(done)});
      }
      return out;
    },false);}
  };
}
