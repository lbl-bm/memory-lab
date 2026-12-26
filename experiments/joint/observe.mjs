import {install} from '../operation-identity/observe.mjs';
import {reconcile} from '../holder-v2/paths.mjs';

// Both selectors run at the same lifecycle boundary. Never retain a selected value
// across calls. The only persistent handles are weak slots from the shared census.
export function pair(link) {
  const observers=globalThis.__mlPair;
  const lab=globalThis.__mlSession,refs=globalThis.__mlRouteRefs;
  const members=observers.map(()=>({operation:[],slots:[]}));
  const links=[];
  let round=-1,finished=false;
  function each(fn){
    observers.forEach((observer,i)=>{
      const row=members[i];
      if(row.reason)return;
      try{fn(observer,row,i);}
      catch(e){
        if(finished)throw e;
        lab.withdraw(i);
        members[i]={reason:/^[a-z-]{1,45}$/.test(e.message)?e.message:'unresolved-selection',operation:[],slots:[]};
      }
    });
    if(members.every(m=>m.reason))throw Error(members[0].reason);
  }
  function relation(index){
    const [a,b]=members.map(m=>refs[m.slots[index]]?.deref());
    if(!a||!b)return 'unavailable';
    let v=a;
    for(const k of link){
      if(!v||!['object','function'].includes(typeof v))return 'unavailable';
      const d=Object.getOwnPropertyDescriptor(v,k);
      if(!d||!('value' in d))return 'unavailable';
      v=d.value;
    }
    return v===b?'identity-match':'mismatch';
  }
  globalThis.__mlOperation={
    before(){round++;each(o=>o.before());},
    pick(role){
      each((o,row,i)=>{
        const peer=role==='check'||role==='companion';
        const v=o.pick(peer?'peer':'opened');
        if(role!=='check')row.slots.push(lab.watch(v,role,i));
      });
      if(link&&role!=='check')links.push({round,opened:relation(links.length)});
    },
    after(){each((o,row)=>row.operation.push({round,...o.after()}));},
    finish(){
      finished=true;
      links.forEach((item,i)=>{item.final=relation(i);});
      return {members:members.map(({operation,reason})=>({operation,reason})),links};
    }
  };
}

export async function installPair(page,spec){
  await page.evaluate(()=>{globalThis.__mlPair=[];});
  for(const selection of [spec,spec.also]){
    try{
      await page.evaluate(install,{...selection,also:true});
      await page.evaluate(()=>{globalThis.__mlPair.push(globalThis.__mlOperation);});
    }catch{
      await page.evaluate(()=>{globalThis.__mlPair.push({pick(){throw Error('invalid-selector');}});});
    }
  }
  await page.evaluate(pair,spec.link);
}

export function relatedOutput(row,session,observed){
  const facts=session.related.filter(f=>f.role!=='warmup');
  const paths=session.heap?facts.filter(t=>t.role==='retired').map(t=>{
    const x=session.heap.paths[t.slot];
    return {phase:t.phase,status:x.status,id:x.id,path:x.path?.map(n=>[n.id,n.name,n.to?.type,n.to?.name])};
  }):undefined;
  return {...row,facts,paths,checks:observed?(facts.length?reconcile(observed,facts):[]):undefined};
}
