// Test workload. Two ordinary owners and weak lookup of callback receivers for business rebinding.
// Policy, capacity, expected results and deletion histories live outside the page.
export function installQueue(records) {
  const home={entries:[]}, side={entries:[]}, receivers=new WeakMap(), hits=[];
  globalThis.qualityWorkspace=home;
  globalThis.qualityKeeper=side;
  let mounted=[], serial=0, port, acknowledge;
  class Item {
    constructor(){this.key=++serial;hits[this.key]=0;}
    receive(){hits[this.key]++;}
  }
  const bind=item=>{const cb=item.receive.bind(item);receivers.set(cb,new WeakRef(item));return cb;};
  const callback=(entry,secondary)=>records&&!secondary?entry.run:entry;
  const key=cb=>receivers.get(cb).deref().key;
  globalThis.qualityMount=n=>{mounted=Array.from({length:n},()=>{const item=new Item();return {item,cb:bind(item)};});};
  globalThis.qualityMounted=i=>mounted[i].item;
  globalThis.qualityCommit=(victims,move,rebind,recycle)=>{
    const incoming=mounted.map(m=>m.cb);
    for(const v of victims){
      const i=home.entries.findIndex(e=>key(callback(e,false))===v);
      if(i<0)throw Error('Missing resident');
      const old=home.entries[i],cb=callback(old,false);
      if(v===move)side.entries.push(cb);
      if(records && incoming.length){
        const next=incoming.shift();
        if(recycle)old.run=next;else home.entries[i]={run:next};
      }else home.entries.splice(i,1);
    }
    for(const cb of incoming)home.entries.push(records?{run:cb}:cb);
    if(rebind){
      const i=home.entries.findIndex(e=>key(callback(e,false))===rebind);
      const item=receivers.get(callback(home.entries[i],false)).deref(),next=bind(item);
      if(records)home.entries[i].run=next;else home.entries[i]=next;
    }
    mounted=[];
  };
  const run=()=>{for(const e of home.entries)callback(e,false)();};
  if(records){port=new MessageChannel();port.port1.onmessage=()=>{run();acknowledge();acknowledge=null;};}
  globalThis.qualityPulse=async ()=>{
    const before=hits.slice();
    if(records)await new Promise(resolve=>{acknowledge=resolve;port.port2.postMessage(1);});
    else await new Promise(resolve=>requestAnimationFrame(()=>{run();resolve();}));
    const middle=hits.slice();
    for(const cb of side.entries)cb();
    return {primary:middle.slice(1).map((v,i)=>v-before[i+1]),secondary:hits.slice(1).map((v,i)=>v-middle[i+1])};
  };
  globalThis.qualityLayout=()=>[home.entries.map(e=>key(callback(e,false))),side.entries.map(key)];
  globalThis.qualityObjects=()=>[home.entries,...home.entries.flatMap(e=>[e,callback(e,false)]),side.entries,...side.entries.flatMap(cb=>[cb,cb])];
}
