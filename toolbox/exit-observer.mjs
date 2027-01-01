// Serialized into an isolated, trusted local page. Keep no strong application
// references across checkpoints. Only finish() in browser.mjs reads the slots.
export function installExitObserver(){
  if(globalThis.__mlDiscovery||Object.hasOwn(globalThis,'__mlExitSample'))return false;
  const ids=new WeakMap(),slots=new Map();
  let serial=0,prior=new Map();
  const data=(obj,key)=>Object.getOwnPropertyDescriptor(obj,key)?.value;
  const ref=value=>value&&(typeof value==='object'||typeof value==='function');
  function identity(value){
    if(!ids.has(value))ids.set(value,++serial);
    return ids.get(value);
  }
  // Only public, own array properties. No property names, application payloads,
  // getter calls or array contents leave the page, just sizes and known ids.
  function arrays(frame){
    const rows=[];
    for(const key of Object.keys(globalThis)){
      const value=data(globalThis,key);
      if(!Array.isArray(value)||value===globalThis.__mlRouteRefs)continue;
      if(rows.length===32){frame.arrayLimit=true;break;}
      const length=data(value,'length'),matches=[];
      if(length>128){frame.arrayLimit=true;continue;}
      for(let i=0;i<length;i++){
        const item=data(value,i);
        if(ref(item)&&ids.has(item))matches.push([i,ids.get(item)]);
      }
      rows.push({owner:identity(value),length,matches});
    }
    return rows;
  }
  function sample(stage,cycle){
    const entries=[],frame={stage,cycle,entries,skipped:0,limited:false,untracked:0};
    const pending=[],seen=new WeakSet();
    function note(value,path){
      if(!ref(value)||value===globalThis||value instanceof Node)return;
      if(entries.length===96){frame.limited=true;return;}
      const id=identity(value);
      if(stage==='open'&&cycle>0&&prior.get(JSON.stringify(path))!==id&&!slots.has(id)){
        // 24 slots plus document and at most 4 x 8 DOM observations fit in 64.
        if(slots.size>=8*cycle)frame.untracked++;
        else slots.set(id,globalThis.__mlRouteRefs.push(new WeakRef(value))-1);
      }
      entries.push({path,id,slot:slots.get(id),kind:typeof value});
      if(path.length<3&&!seen.has(value)&&typeof value!=='function'){
        seen.add(value);
        pending.push({value,path});
      }
    }
    function children({value,path}){
      if(value instanceof Map||value instanceof Set){
        let i=0;
        for(const [k,v] of (value instanceof Map?Map.prototype.entries:Set.prototype.entries).call(value)){
          if(i===32){frame.limited=true;break;}
          const name=['string','number'].includes(typeof k)?typeof k+':'+String(k):'#'+i;
          if(ref(k)&&k!==v)note(k,[...path,'key:'+i]);
          note(v,[...path,'entry:'+name]);
          i++;
        }
        return;
      }
      const proto=Object.getPrototypeOf(value);
      // An opaque instance is itself a usable identity. Do not walk its internals.
      if(proto!==Object.prototype&&proto!==null&&!Array.isArray(value)){frame.skipped++;return;}
      const keys=Object.keys(value);
      if(keys.length>32)frame.limited=true;
      for(const k of keys.slice(0,32)){
        const d=Object.getOwnPropertyDescriptor(value,k);
        if(!d||!('value' in d)){frame.skipped++;continue;}
        note(d.value,[...path,k]);
      }
    }
    try{
      const lab=data(globalThis,'lab'),services=lab&&data(lab,'services');
      const catalog=typeof services==='function'&&Reflect.apply(services,lab,[]);
      if(!(catalog instanceof Map))return {...frame,unavailable:true};
      let n=0;
      for(const [name,value] of Map.prototype.entries.call(catalog)){
        if(++n>32){frame.limited=true;break;}
        if(typeof name==='string')note(value,[name]);
        else frame.skipped++;
      }
      // Breadth first. A busy nested store cannot consume another root's slots.
      for(const item of pending)children(item);
      if(stage==='before')prior=new Map(entries.map(e=>[JSON.stringify(e.path),e.id]));
    }catch{return {...frame,unavailable:true};}
    try{frame.arrays=arrays(frame);}catch{frame.arrayLimit=true;}
    return frame;
  }
  Object.defineProperty(globalThis,'__mlExitSample',{value:sample});
  return true;
}
