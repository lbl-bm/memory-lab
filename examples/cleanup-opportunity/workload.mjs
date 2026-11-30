// Business workload. Receipt collection is external and optional. event.data is
// the routing context used by both real handlers, including when profiling is off.
export function installWorkload() {
  const host = document.body.appendChild(document.createElement('button'));
  const event = 'pointerup';
  const active = new Map();
  const gates = [];
  const acknowledgements = [];
  const subjects = [];
  let spec, serial = 0, firstKey, secondKey;
  class Receiver {
    constructor() { this.count = 0; }
    deliver(e) { this.count += e.data.weight; }
  }
  function meter(e) { e.data.samples++; }
  function barrier(scope) {
    scope.finished = new Promise(resolve => { scope.complete = resolve; });
  }
  function release(scope) {
    const tagged = event + '.' + scope.namespace;
    jQuery(host).off(tagged, meter);
    const remaining = () => {
      const fn = scope.forward.deref();
      if (!scope.keep) jQuery(host).off(tagged);
      active.delete(scope.key);
      if (scope.ack) {
        // A short-lived acknowledgement subscription after handoff, using the
        // same scope, callback, owner and namespace but a NEW registration.
        jQuery(host).on(tagged, scope, fn);
        acknowledgements.push(() => jQuery(host).off(tagged, fn));
      }
    };
    if (scope.wait) return new Promise(resolve => gates.push(() => { remaining(); resolve(); }));
    remaining();
    return Promise.resolve();
  }
  function disposePanel() {
    this.panel.remove();
    const done=this.finished;
    release(this).then(this.complete);
    if (spec.mode==='remount') done.then(()=>afterDispose(this));
    return done;
  }
  function disposeStream() {
    this.reader.cancel().then(this.complete);
    return this.finished;
  }
  function addScope(receiver, fn, {keep = false, wait = false, ack = false} = {}) {
    const key = ++serial;
    const scope = {key, namespace:'lane'+key, weight:1, samples:0, keep, wait, ack, forward:new WeakRef(fn)};
    barrier(scope);
    if (spec.form === 'panel') {
      scope.panel = document.body.appendChild(document.createElement('section'));
      scope.dispose = disposePanel;
    } else {
      const source = new ReadableStream({cancel() { return release(scope); }});
      scope.reader = source.getReader();
      scope.dispose = disposeStream;
    }
    active.set(key,scope);
    const tagged = event+'.'+scope.namespace;
    jQuery(host).on(tagged,scope,fn).on(tagged,scope,meter);
    return key;
  }
  function mount(cycle) {
    const receiver = new Receiver(), fn = receiver.deliver.bind(receiver);
    if (cycle !== 1) { addScope(receiver,fn); return; }
    const mode = spec.mode;
    firstKey = addScope(receiver,fn,{keep:['residual','siblings','dual-residual','no-receipt','remount'].includes(mode),
      wait:['pending','late-release'].includes(mode),ack:mode==='rebind'});
    subjects.push(new WeakRef(receiver));
    if (['dual-clean','dual-residual'].includes(mode)) secondKey=addScope(receiver,fn);
    if (['siblings','other-scope'].includes(mode)) {
      const other=new Receiver(); secondKey=addScope(other,other.deliver.bind(other)); subjects.push(new WeakRef(other));
    }
  }
  function actions() {
    if (spec.mode==='mounted') return [];
    return [spec.mode==='other-scope'?secondKey:firstKey];
  }
  function afterDispose(scope) {
    if (spec.mode!=='remount') return;
    // The same wrapper and primary record enter a new mount generation.
    barrier(scope);scope.panel=document.body.appendChild(document.createElement('section'));
    active.set(scope.key,scope);
    jQuery(host).on(event+'.'+scope.namespace,scope,meter);
  }
  function behavior() {
    const targets=subjects.map(w=>w.deref()),before=targets.map(v=>v?.count??0);
    host.dispatchEvent(new Event(event));
    return targets.map((v,i)=>(v?.count??0)-before[i]);
  }
  function catalog() {
    const records=jQuery._data(host,'events')?.[event]??[];
    return records.filter(r=>r.handler!==meter).map(r=>({key:r.data.key,namespace:r.namespace}));
  }
  globalThis.qualityWorkspace={};globalThis.qualityEventRoot=host;
  globalThis.app={configure(s){spec=s;},mount,actions,lookup:key=>active.get(key),
    dispatch(scope) { return scope.dispose(); },
    label:i=>subjects[i]?.deref(),behavior,catalog,
    record:i=>(jQuery._data(host,'events')?.[event]??[]).filter(r=>r.handler!==meter)[i],
    settle:()=>new Promise(resolve=>setTimeout(resolve,0)),
    later(){if(spec.mode==='late-release')for(const open of gates.splice(0))open();},
    finish(){for(const open of gates.splice(0))open();for(const stop of acknowledgements.splice(0))stop();}
  };
}
