// This function is serialized into a trusted local page. Keep only primitive
// identities between steps. The existing GC boundary owns all WeakRef reads.
export function install(){
  const identities=new WeakMap(),slots=new Map();
  let next=1,prior=new Map();
  const limit=96;
  function sample(stage,cycle){
    const seen=new WeakSet(),entries=[];
    let limited=false,skipped=0;
    function note(value,path,depth){
      if(!value||!['object','function'].includes(typeof value)||value instanceof Node||value===globalThis)return;
      if(entries.length>=limit){limited=true;return;}
      if(!identities.has(value))identities.set(value,next++);
      const id=identities.get(value),key=JSON.stringify(path);
      if(stage==='open'&&cycle>0&&prior.get(key)!==id&&!slots.has(id)){
        const refs=globalThis.__mlRouteRefs;
        // Reserve room for the document and 4 x 8 DOM slots in the frozen runner.
        if(slots.size>=24)limited=true;
        else slots.set(id,refs.push(new WeakRef(value))-1);
      }
      entries.push({path,id,slot:slots.get(id),kind:typeof value});
      if(!depth||seen.has(value)||typeof value==='function')return;
      seen.add(value);
      if(value instanceof Map||value instanceof Set){
        let i=0;
        for(const [k,v] of (value instanceof Map?Map.prototype.entries:Set.prototype.entries).call(value)){
          if(i>=32||entries.length>=limit){limited=true;break;}
          const primitive=typeof k==='string'||typeof k==='number';
          const name=primitive?typeof k+':'+String(k):'#'+i;
          if(!primitive&&k!==v)note(k,[...path,'key:'+i],depth-1);
          note(v,[...path,'entry:'+name],depth-1);
          i++;
        }
        return;
      }
      const proto=Object.getPrototypeOf(value);
      if(proto!==Object.prototype&&proto!==null&&!Array.isArray(value)){skipped++;return;}
      const keys=Object.keys(value);
      if(keys.length>32)limited=true;
      for(const k of keys.slice(0,32)){
        const d=Object.getOwnPropertyDescriptor(value,k);
        if(!d||!('value' in d)){skipped++;continue;}
        note(d.value,[...path,k],depth-1);
      }
    }
    const services=globalThis.lab?.services?.();
    if(!(services instanceof Map))return {stage,cycle,entries,unavailable:true};
    let n=0;
    for(const [name,value] of Map.prototype.entries.call(services)){
      if(++n>32){limited=true;break;}
      if(typeof name!=='string'){skipped++;continue;}
      note(value,[name],2);
    }
    if(stage==='before')prior=new Map(entries.map(r=>[JSON.stringify(r.path),r.id]));
    return {stage,cycle,entries,limited,skipped};
  }
  Object.defineProperty(globalThis,'__mlDiscovery',{value:sample});
}

// No subject, selector, predicate, application key or registration is supplied.
export function wrap(scenario,frames,cycles){
  if(scenario.subject||scenario.joint)throw Error('Use the public scenario without a subject');
  const snapshot=async(page,stage,cycle)=>{
    const frame=await page.evaluate(([s,n])=>globalThis.__mlDiscovery(s,n),[stage,cycle]);
    frames.push(frame);
  };
  return {...scenario,
    async setup(page){
      const result=await scenario.setup(page);
      await page.evaluate(install);
      return result;
    },
    async action(page,n){
      if(n<=cycles)await snapshot(page,'before',n);
      const result=await scenario.action(page,n);
      if(n<=cycles)await snapshot(page,'open',n);
      return result;
    },
    async back(page,n){
      const result=await scenario.back(page,n);
      if(n<=cycles)await snapshot(page,'returned',n);
      return result;
    },
    async followup(page){
      const result=await scenario.followup?.(page);
      await snapshot(page,'followup',cycles);
      return result;
    }
  };
}
