// Installed at document birth only after review of every author writer in the closed build.
// All retained application identities are weak keys. Counts are strings and numbers.
export function installLedger(token){
  const owners=new WeakMap();
  let writes=0,ownerCount=0,capacityFault=null;
  const proto=EventTarget.prototype, add=proto.addEventListener, remove=proto.removeEventListener;
  let holder=HTMLElement.prototype;
  while(holder&&!Object.hasOwn(holder,'onclick'))holder=Object.getPrototypeOf(holder);
  const click=holder&&Object.getOwnPropertyDescriptor(holder,'onclick');
  if(!click?.configurable||typeof click.set!=='function')return;
  function state(owner){
    if(capacityFault)return null;
    if(++writes>2048){capacityFault='writer-operation-cap';return null;}
    let v=owners.get(owner);
    if(!v){if(++ownerCount>256){capacityFault='writer-owner-cap';return null;}
      v={seen:new WeakMap(),counts:new Map(),reason:null,click:false,total:0};owners.set(owner,v);}
    return v;
  }
  function capture(options){
    if(options==null||typeof options==='boolean')return !!options;
    // Admitted sources use ordinary literal records only. Never evaluate option getters.
    if(Object.getPrototypeOf(options)!==Object.prototype)return null;
    const d=Object.getOwnPropertyDescriptors(options);
    if(Object.keys(d).some(k=>!['once','capture','passive'].includes(k)||!('value' in d[k])||typeof d[k].value!=='boolean')||d.once?.value)return null;
    return d.capture?.value??false;
  }
  function update(s,key,n){
    s.total+=n;if(s.total>32){s.reason='independent-census-cap';return;}
    const value=(s.counts.get(key)??0)+n;
    if(value)s.counts.set(key,value);else s.counts.delete(key);
  }
  function track(native,adding){
    return function(type,cb,options){
      const s=state(this);if(!s)return Reflect.apply(native,this,arguments);
      if(cb!=null&&typeof cb!=='function')s.reason??='object-registration-may-run-accessors';
      let cap=null;
      if(!s.reason&&cb!=null){
        if(typeof type==='string'&&type.length<=128)cap=capture(options);
        if(cap===null)s.reason='unsupported-registration-options';
      }
      const result=Reflect.apply(native,this,arguments);
      if(!s.reason&&cb!=null){
        const key=JSON.stringify([type,cap]),known=s.seen.get(cb)??new Set();
        if(adding&&!known.has(key)){known.add(key);s.seen.set(cb,known);update(s,key,1);}
        if(!adding&&known.delete(key)){update(s,key,-1);if(!known.size)s.seen.delete(cb);}
      }
      return result;
    };
  }
  const wrappedAdd=track(add,true),wrappedRemove=track(remove,false);
  Object.defineProperty(proto,'addEventListener',{...Object.getOwnPropertyDescriptor(proto,'addEventListener'),value:wrappedAdd});
  Object.defineProperty(proto,'removeEventListener',{...Object.getOwnPropertyDescriptor(proto,'removeEventListener'),value:wrappedRemove});
  function setClick(value){
    const s=state(this);if(!s)return Reflect.apply(click.set,this,[value]);if(value!=null&&typeof value!=='function')s.reason??='opaque-dom0-writer';
    Reflect.apply(click.set,this,[value]);
    if(!s.reason){const active=typeof value==='function';if(s.click!==active)update(s,JSON.stringify(['click',false]),active?1:-1);s.click=active;}
  }
  Object.defineProperty(holder,'onclick',{...click,set:setClick});
  function census(owner){
    const s=owners.get(owner);
    if(capacityFault)return {ok:false,reason:capacityFault};
    if(proto.addEventListener!==wrappedAdd||proto.removeEventListener!==wrappedRemove||Object.getOwnPropertyDescriptor(holder,'onclick').set!==setClick)return {ok:false,reason:'writer-changed'};
    if(s?.reason)return {ok:false,reason:s.reason};
    const keys=[];
    for(const [k,n] of s?.counts??[]){
      if(n<0||keys.length+n>32)return {ok:false,reason:'independent-census-cap'};
      for(let i=0;i<n;i++)keys.push(k);
    }
    return {ok:true,keys:keys.sort()};
  }
  let pending;
  Object.defineProperty(window,token,{value:function(owner,marker){
    if(!owner){const last=pending;pending=null;return last?.marker===marker?last.value:null;}
    pending={marker,value:{...census(owner),writerWork:{writes,owners:ownerCount}}};return owner;
  }});
}
