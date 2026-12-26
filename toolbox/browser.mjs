// Bundled before application code. No listeners, mutation observer or object
// handles for the DOM census. No classification from names or from heap size.
import { observationMeter } from '../src/observation-meter.mjs';
import { ownershipObserver, nativeBudget } from '../src/ownership-observer.mjs';
import { installResourceObserver } from '../src/resource-observer.mjs';

export function install(instrument) {
  const refs=[], facts=[], dom=[], related=[];
  const known=new WeakSet();
  let prior, phase='setup', peer, reads=0;
  const meter=instrument ? observationMeter() : null;
  // Resource records can discover an object before its lifecycle declaration.
  // Preserve the allocation's exact phase without retaining the object.
  const allocations=[];
  if (meter) {
    const record=meter.record;
    meter.record=(layer,op,result,at=meter.current)=>{
      if (layer==='objects' && result==='kept') allocations.push({phase:at,op});
      record(layer,op,result,at);
    };
  }
  const writes=instrument ? ownershipObserver(meter) : null;
  const observer=instrument ? installResourceObserver({
    meter, ...nativeBudget, registry:{sites:[]},epochId:crypto.randomUUID()
  }) : null;
  if (instrument) globalThis.__mlWrites=writes;
  globalThis.__mlRouteRefs=refs;
  const id=value=>{
    if (!value || !['object','function'].includes(typeof value)) throw Error('missing-subject');
    if (known.has(value)) throw Error('reused-subject');
    known.add(value);
    return refs.push(new WeakRef(value))-1;
  };
  function watch(value,role,member=0) {
    const slot=id(value);
    const label=role==='companion'?'peer':phase;
    const objectId=observer?.trackObject(value,label);
    if (writes && (!objectId || !writes.watch(value,objectId,label))) throw Error('probe-enrollment-failed');
    (member?related:facts).push({slot,label,role,phase,objectId,ended:false});
    if (!member && role==='companion') peer=slot;
    return slot;
  }
  function elements() {
    const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);
    const nodes=[];
    while(walk.nextNode()) {
      if (nodes.length>=20000) return null;
      nodes.push(walk.currentNode);
    }
    return nodes;
  }
  globalThis.__mlSession={
    phase(value) { phase=value; meter?.phase(value); },
    watch,
    withdraw(member) { (member?related:facts).length=0; },
    confirm(value) { if (!value || refs[peer]?.deref()!==value) throw Error('companion-replaced'); },
    before() {
      if (!refs.length) id(document);
      const nodes=elements();
      prior=nodes && new WeakSet([document.body,...nodes]);
    },
    mounted() {
      const nodes=prior && elements();
      const added=nodes?.filter(n=>!prior.has(n) && prior.has(n.parentElement));
      prior=null;
      const slots=(added??[]).filter(n=>!known.has(n)).slice(0,8).map(n=>({slot:id(n),tag:n.localName}));
      dom.push({phase,slots,found:added?.length??null,limited:!added || added.length>8});
    },
    closed() {
      for (const f of [...facts,...related]) if (f.phase===phase && f.role!=='companion') f.ended=true;
      for (const row of dom.at(-1).slots) {
        const n=refs[row.slot].deref();
        row.detached=n ? !n.isConnected : null;
      }
    },
    finish() {
      if (reads++) throw Error('duplicate-final-read');
      // Read weak references once after the final collection. No reopen
      // business checks or CDP handle lookups until this boundary is closed.
      const alive=refs.map(ref=>!!ref.deref());
      for (const f of [...facts,...related]) f.alive=alive[f.slot];
      for (const round of dom) for (const n of round.slots) {
        n.alive=alive[n.slot];
        n.connected=n.alive?refs[n.slot].deref().isConnected:null;
      }
      let probe=null;
      if (observer) {
        const journal=writes.snapshot();
        const {resources,events,objects,coverage,declarations}=observer.report();
        probe={journal,counts:meter.report(),native:{resources,events,coverage},
          allocations,objects,declarations,
          report:{resources:resources.length,events:events.length,objects:objects.length}};
        delete globalThis.__mlWrites;
      }
      return {facts,related,dom,alive,probe};
    },
    resolve(keys) {return keys.map(key=>observer.resolve(key));}
  };
}
