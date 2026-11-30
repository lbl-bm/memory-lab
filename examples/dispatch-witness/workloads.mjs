export function installHeldout(mode) {
  const root = document.body.appendChild(document.createElement('button'));
  const type = 'pointerup';
  const other = mode.startsWith('other-') || mode === 'weak-hub';
  const count = mode === 'warm' ? 1 : 2;
  class Item {
    handle() { this.calls = (this.calls ?? 0) + 1; }
    closure() { return () => this.handle(); }
  }
  const independent = new Map();
  function deliver() {
    for (const entry of independent.values()) {
      const fn = mode === 'weak-hub' ? entry.deref() : entry;
      fn?.();
    }
  }
  const first = [], retired = [], tracked = [];
  globalThis.qualityWorkspace = {};
  globalThis.qualityEventRoot = root;
  let tick = 0, mounted = null;
  function remove(row) {
    if(other) independent.delete(row.key);
    else { const h=row.ref.deref(); if(h) jQuery(root).off(type+'.'+row.ns,h); }
  }
  function add(item,lane) {
    const fn=lane===0 ? item.handle.bind(item) : item.closure();
    const row={key:tick+'-'+lane,ns:lane===0?'left':'right',ref:new WeakRef(fn)};
    if (other) { if(!independent.size)root.addEventListener(type,deliver);independent.set(row.key,mode==='weak-hub'?new WeakRef(fn):fn); }
    else jQuery(root).on(type+'.'+row.ns,fn);
    tracked.push(row);
    return row;
  }
  globalThis.qualityMount=()=>{
    tick++;
    mounted=Array.from({length:count},(_,lane)=>{
      const label=new Item();
      if(tick===1)first.push(new WeakRef(label));
      if(mode==='weak-hub')retired.push(label);
      if(mode==='stable-pair'&&tick>1)return {label};
      if((mode==='rotate'&&tracked.length>=4)||(mode==='warm'&&tracked.length>=12))remove(tracked.shift());
      return {label,row:add(label,lane)};
    });
  };
  globalThis.qualityMounted=i=>mounted[i].label;
  globalThis.qualityClose=()=>{
    if(mode==='paired-off'||mode==='other-clean'){
      for(const {row} of mounted)remove(row);
      tracked.length=0;
      if(other&&!independent.size)root.removeEventListener(type,deliver);
    }
    if(mode==='remove-lane'&&tick===1)retired.push(mounted[0].label);
    mounted=null;
  };
  globalThis.qualityFollowup=()=>{
    if(mode==='remove-lane') jQuery(root).off('.left');
    if(mode==='other-hub') for(const row of tracked.filter(r=>r.ns==='left'))remove(row);
  };
  globalThis.checkResponse=()=>{
    const subjects=first.map(r=>r.deref()), old=subjects.map(v=>v?.calls??0);
    root.dispatchEvent(new Event(type));
    return subjects.map((v,i)=>(v?.calls??0)-old[i]);
  };
}
