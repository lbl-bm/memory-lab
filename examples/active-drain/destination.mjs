// These observers read the public destination; they do not consult application objects.
import {measuredSession} from '../../src/local-listener-probe.mjs';

export async function readDatabase(keys){
  const db=await new Promise((ok,bad)=>{const x=indexedDB.open('deliveries',1);x.onsuccess=()=>ok(x.result);x.onerror=()=>bad(x.error);});
  try{
    return await new Promise((ok,bad)=>{
      const t=db.transaction('receipts','readonly'),rows=keys.map(()=>[]),store=t.objectStore('receipts');
      for(const [i,key] of keys.entries()){const query=store.get(key);query.onsuccess=()=>{if(query.result!==undefined)rows[i]=[{key,body:query.result}];};}
      t.oncomplete=()=>ok(rows);t.onabort=()=>bad(t.error);
    });
  }finally{db.close();}
}
export async function destination(page,context,channel){
  const received=[],pending=new Set(),faults=[],cost={physicalFiles:0,fileBytes:0,readbacks:0,observedKeys:0,wallMs:0};
  let wire=null,world=null;
  if(channel==='download')page.on('download',d=>{
    const task=(async()=>{
      const stream=await d.createReadStream();if(!stream)throw Error('Missing browser download stream');
      const parts=[];let bytes=0;
      for await(const b of stream){bytes+=b.length;if(bytes>512)throw Error('Download exceeds receipt bound');parts.push(b);}
      if(await d.failure())throw Error('Browser download failed');
      const item={key:d.suggestedFilename(),body:Buffer.concat(parts).toString('utf8')};
      received.push(item);cost.physicalFiles++;cost.fileBytes+=bytes;
    })().catch(e=>faults.push(e.message));pending.add(task);void task.finally(()=>pending.delete(task));
  });
  if(channel==='indexeddb'){
    wire=measuredSession(await context.newCDPSession(page),'external-destination');
    const tree=await wire.send('Page.getFrameTree');
    world=(await wire.send('Page.createIsolatedWorld',{frameId:tree.frameTree.frame.id,worldName:'read-only-delivery-audit'})).executionContextId;
  }
  return {key:(who,tag)=>who+'-'+tag+(channel==='download'?'.txt':''),async read(keys,waitFor=null){
    const t=performance.now();cost.readbacks++;cost.observedKeys+=keys.length;
    try{
      if(wire){
        const expr='('+readDatabase.toString()+')('+JSON.stringify(keys)+')';
        const result=await wire.send('Runtime.evaluate',{contextId:world,expression:expr,returnByValue:true,awaitPromise:true});
        if(result.exceptionDetails||!Array.isArray(result.result.value))throw Error('Independent database transaction failed');
        return result.result.value;
      }
      if(waitFor){const until=performance.now()+2500;while(!received.some(r=>r.key===waitFor)&&!faults.length&&performance.now()<until)await new Promise(done=>setTimeout(done,10));}
      await Promise.all([...pending]);if(faults.length)throw Error(faults.join(', '));
      return keys.map(key=>received.filter(row=>row.key===key).map(row=>({...row})));
    }finally{cost.wallMs+=performance.now()-t;}
  },finish:()=>({...cost,wire:wire?.finish()??null})};
}
