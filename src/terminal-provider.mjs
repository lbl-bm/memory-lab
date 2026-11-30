import {createHash} from 'node:crypto';

// Installed in a dedicated loopback automation context. Consumer ownership is
// enforced by real shared Web Locks. The application itself requests the exclusive
// retirement fence even when receipt collection is disabled.
export function leaseProtocol() {
  const open=new Map(),fences=new Map(),waiting=new Map();
  async function claim(name,mode,ifAvailable=false,signal){
    let release,resolveStarted;
    const started=new Promise(resolve=>{resolveStarted=resolve;});
    const held=new Promise(resolve=>{release=resolve;});
    const completed=navigator.locks.request(name,{mode,...(ifAvailable?{ifAvailable:true}:{}),...(signal?{signal}:{})},async lock=>{
      resolveStarted(!!lock);if(lock)await held;
    });
    return {started,release,completed};
  }
  return {
    async use(scope,consumer){const id=scope.key+'/'+consumer;if(open.has(id))throw Error('duplicate lease');
      const h=await claim(scope.key,'shared');if(!await h.started)throw Error('missing grant');open.set(id,h);},
    has(scope,consumer){return open.has(scope.key+'/'+consumer);},
    async retire(scope){const id=scope.key+'/view',h=open.get(id);if(!h)throw Error('missing view lease');
      h.release();await h.completed;open.delete(id);
      const fence=await claim(scope.key,'exclusive',true);const granted=await fence.started;if(granted)fences.set(scope.key,fence);
      return granted;},
    async reopen(scope){const h=fences.get(scope.key);if(!h)throw Error('no retirement fence');
      h.release();await h.completed;fences.delete(scope.key);},
    async admitQueued(scope){const w=waiting.get(scope.key);if(!w)throw Error('no pending consumer');
      await this.reopen(scope);if(!await w.h.started)throw Error('queued grant missing');waiting.delete(scope.key);open.set(scope.key+'/export',w.h);},
    async queue(scope){const ctl=new AbortController();const h=await claim(scope.key,'shared',false,ctl.signal);
      h.completed.catch(()=>{});waiting.set(scope.key,{ctl,h});}
  };
}

export async function readLockTable() {
  const {held,pending}=await navigator.locks.query();
  const row=x=>({name:x.name,mode:x.mode,clientId:x.clientId});
  return {held:held.map(row),pending:pending.map(row)};
}

// CDP calls this function on the resolved public receiver, then drops the entire
// object group before another heap is taken. It returns no application object.
export async function terminalOperation(kind,perform) {
  if(!perform)return {operation:'unobserved'};
  if(kind==='abort'){
    const before=this.signal.aborted;this.abort();
    return {operation:'abort',before,after:this.signal.aborted};
  }
  if(kind==='stream'){
    await this.close();await this.closed;
    return {operation:'stream-close',close:'fulfilled',closed:'fulfilled'};
  }
  throw Error('Unavailable native operation');
}
export const providerHash=createHash('sha256').update([leaseProtocol,readLockTable,terminalOperation]
  .map(f=>f.toString().replaceAll('\r\n','\n')).join('\n')).digest('hex');
