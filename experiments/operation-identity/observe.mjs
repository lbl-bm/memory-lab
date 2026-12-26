// Serialized into the renderer. The observer retains only weak identities and counts.
export function install(spec) {
  const {opened,peer=opened,where={},peerWhere={},keysIn,peerKeysIn}=spec;
  const field=k=>typeof k==='string' && /^[\w$.-]{1,96}$/.test(k) &&
    !/^(?:__ml|__proto__$|constructor$|prototype$)/.test(k);
  const fail=reason=>{throw Error(reason);};
  // A witness only filters candidates. It must never become the tracked object.
  const {witness,peerWitness=witness}=spec;
  for(const path of [witness,peerWitness]){
    if(path!==undefined&&(!Array.isArray(path)||!path.length||path.length>16||
      !path.every(field)))fail('invalid-witness');
  }
  for(const path of [opened,peer,keysIn,peerKeysIn].filter(p=>p!==undefined)){
    if(!Array.isArray(path)||!path.length||path.length>16||!field(path[0]))fail('invalid-selector');
    for(const k of path.slice(1)){
      if(typeof k!=='string'||!(field(k)||['@items','@set','@values','@keys'].includes(k)||
        /^@(?:get:[\w.-]{1,96}|(?:items|values|keys|set):\d{1,4})$/.test(k)||
        k.startsWith('@lookup:')&&field(k.slice(8))))fail('invalid-selector');
    }
  }
  for(const test of [where,peerWhere]){
    if(!test||typeof test!=='object'||Array.isArray(test)||Object.keys(test).length>8)fail('invalid-filter');
    for(const [k,v] of Object.entries(test)){
      if(!field(k)||v!==null&&!['boolean','number','string'].includes(typeof v))fail('invalid-filter');
    }
  }
  const object=v=>v!==null&&['object','function'].includes(typeof v);
  function own(v,k){
    const d=Object.getOwnPropertyDescriptor(v,k);
    if(d&&!('value' in d))fail('selector-accessor');
    return d?.value;
  }
  function select(companion=false,filter=true){
    const services=globalThis.lab.services();
    let left=spec.also?2048:4096;
    function resolve(path,keys){
      const found=new Set();
      function visit(v,i,map){
        if(--left<0)fail('selection-limit');
        if(v==null)return;
        if(i===path.length){if(object(v))found.add(v);return;}
        const k=path[i];
        if(k[0]!=='@')return visit(own(v,k),i+1,map);
        const [op,arg]=k.split(':');
        if(op==='@lookup'){
          if(!map)fail('missing-lookup-map');
          const id=own(v,arg);
          if(id!=null)visit(Map.prototype.get.call(map,id),i+1,map);
        }else if(op==='@get')visit(Map.prototype.get.call(v,arg),i+1,v);
        else if(op==='@items'){
          if(!Array.isArray(v)||v.length>4096)fail('selection-limit');
          for(let j=0;j<v.length;j++)if(arg===undefined||+arg===j)visit(own(v,j),i+1,map);
        }else{
          const set=op==='@set';
          const entries=set?Set.prototype.entries.call(v):Map.prototype.entries.call(v);
          let j=0;
          for(const [key,value] of entries){
            if(--left<0)fail('selection-limit');
            if((arg===undefined||+arg===j)&&(!keys||Map.prototype.has.call(keys,key)))
              visit(op==='@keys'?key:value,i+1,set?map:v);
            j++;
          }
        }
      }
      visit(services.get(path[0]),1);
      return found;
    }
    const index=companion?peerKeysIn:keysIn;
    let keys;
    if(index){
      const anchors=resolve(index);
      if(anchors.size!==1)fail('unresolved-index');
      keys=anchors.values().next().value;
      Map.prototype.has.call(keys,null);
    }
    const all=resolve(companion?peer:opened,keys);
    if(!filter)return {all};
    const tests=Object.entries(companion?peerWhere:where);
    const path=(companion?peerWitness:witness)??[];
    const matches=[...all].filter(candidate=>{
      let v=candidate;
      for(const k of path){
        if(--left<0)fail('selection-limit');
        if(!object(v))return false;
        v=own(v,k);
      }
      return object(v)&&tests.every(([k,x])=>Object.is(own(v,k),x));
    });
    return {all,matches};
  }
  const seen=new WeakSet();
  let prior,active,summary,peerRef;
  globalThis.__mlOperation={
    before(){
      if(prior)fail('operation-order');
      const {all}=select(false,false);
      prior=new WeakSet(all);
      summary={before:all.size};
    },
    pick(role){
      if(role==='peer'){
        const {matches}=select(true);
        if(matches.length!==1)fail('ambiguous-peer');
        if(!peerRef)peerRef=new WeakRef(matches[0]);
        if(peerRef.deref()!==matches[0])fail('companion-replaced');
        return matches[0];
      }
      if(role!=='opened'||!prior||active)fail('operation-order');
      const {matches}=select();
      const fresh=matches.filter(v=>!prior.has(v));
      if(!fresh.length)fail(matches.length?'preexisting-subject':'missing-subject');
      if(fresh.length!==1)fail('ambiguous-subject');
      const v=fresh[0];
      if(seen.has(v)||v===peerRef?.deref())fail('reused-subject');
      seen.add(v);
      active=new WeakRef(v);
      Object.assign(summary,{matched:matches.length,newInScope:fresh.length});
      return v;
    },
    after(){
      if(!active)fail('operation-order');
      const {all}=select(false,false);
      const result={...summary,after:all.size,exit:all.has(active.deref())?'still-in-scope':'left-scope'};
      prior=active=summary=undefined;
      return result;
    }
  };
}
