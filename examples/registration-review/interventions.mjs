import { registrations } from '../browser-witness/collector.mjs';

// Interventions happen after every ranking snapshot and oracle identity read. Only
// native non-global AbortController actions qualify for the review experiment.
export async function postCapture(page, cdp, epochId, checkpoint, rootExpressions, manual) {
  const group = 'review-source-read';
  const owner = (await cdp.send('Runtime.evaluate',{expression:rootExpressions[0],objectGroup:group})).result.objectId;
  let origins;
  try {
    const backend = (await cdp.send('DOM.describeNode',{objectId:owner})).node.backendNodeId;
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners',{objectId:owner,depth:1,pierce:false});
    origins = [];
    for (const entry of listeners.filter(l => l.backendNodeId === backend)) {
      const handle=entry.originalHandler.objectId;
      const id=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:handle})).heapSnapshotObjectId);
      const call=await cdp.send('Runtime.callFunctionOn',{objectId:handle,functionDeclaration:'function(){return globalThis.reviewOrigin(this)}',returnByValue:true});
      origins.push({handlerId:id, type:entry.type,frames:call.result.value});
    }
  } finally { await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group}); }
  const observe = () => registrations(cdp,rootExpressions);
  const checks = [];
  const count = await page.evaluate(() => globalThis.reviewControllerCount ?? 0);
  const dispatch = () => page.evaluate(() => globalThis.reviewDispatch?.() ?? []);
  const add = async (kind,index,action) => {
    const aliveBefore = await dispatch();
    const before = await observe(), beforeAgain = await observe();
    const controllerId = await action();
    const after = await observe(), afterAgain = await observe();
    const aliveAfter = await dispatch();
    if (JSON.stringify(before)!==JSON.stringify(beforeAgain) || JSON.stringify(after)!==JSON.stringify(afterAgain)) throw Error('Unstable intervention bracket');
    checks.push({kind,index,controllerId,before,after});
    return {kind,index,aliveBefore,aliveAfter};
  };
  const effects=[await add('no-op',0,async()=>null)];
  for (let i=0;i<count;i++) effects.push(await add('AbortController.abort',i,async()=>{
    const g='review-one-controller';
    try {
      const h=(await cdp.send('Runtime.evaluate',{expression:'reviewController('+i+')',objectGroup:g})).result.objectId;
      const id=Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId:h})).heapSnapshotObjectId);
      if (!Number.isSafeInteger(id)||id<=0) throw Error('Missing release handle identity');
      const ack=await cdp.send('Runtime.callFunctionOn',{objectId:h,functionDeclaration:'function(){if (!(this instanceof AbortController) || this.signal.aborted) return false; AbortController.prototype.abort.call(this);return this.signal.aborted}',returnByValue:true});
      if (ack.result.value !== true) throw Error('Native abort was not observed');
      return id;
    } finally {await cdp.send('Runtime.releaseObjectGroup',{objectGroup:g});}
  }));
  if(manual) for(let i=0;i<2;i++) {
    const aliveBefore=await dispatch(); await page.evaluate(j=>reviewManualRelease(j),i);
    effects.push({kind:'independent-manual-teardown',index:i,aliveBefore,aliveAfter:await dispatch()});
  }
  return {evidence:{version:1,epochId,phase:checkpoint.phase,cycle:checkpoint.cycle,snapshotSha256:checkpoint.snapshotSha256,checks},diagnostics:{origins,effects}};
}
