import {usable,location} from './mechanism.mjs';
import {registrationSites} from './registration-sites.mjs';

const named=n=>n.type==='object'&&/^[A-Za-z_$][\w$]{0,63}$/.test(n.name)&&
  !/^(?:Array|Object|Set|Map|Window|Function|WeakRef|Promise)$/.test(n.name);
const captures=n=>n?.to?.type==='context'||n?.to?.name==='bound_this';
const registry=n=>n.to?.type==='property'&&/^_*(events?|handlers?|listeners?|subscriptions?|callbacks?)$/i.test(n.to.name);
const eventName=s=>/^[A-Za-z][\w:-]{0,63}$/.test(s)?s:undefined;

// The callback nearest the captured object is the application's callback,
// even when the browser is holding a different wrapper further up the path.
export function responsibility(path,ledger,lookup){
  if(!usable(path))return;
  const first=path.findIndex((n,i)=>n.type==='closure'&&path[i-1]?.type==='native');
  if(first<1||!path.slice(0,first).some(n=>n.type==='native'&&/EventListener/.test(n.name)))return;
  const target=path.slice(0,first).findLast(n=>n.type==='native'&&/^(?:HTMLDocument|Document|Window)\b/.test(n.name));
  const host=target?.name==='Window'?'window':target?'document':undefined;
  const native=ledger?.rows.filter(r=>r.callback===path[first].id&&r.target===host)??[];
  const listener=native.length===1?native[0]:null;
  const actors=[];
  for(let i=first+1;i<path.length-1;i++){
    const n=path[i];
    if(!named(n))continue;
    const bound=captures(path[i-1]),source=registry(n);
    if(!bound&&!source)continue;
    if(bound){
      const callback=path.slice(first,i).findLast(v=>v.type==='closure');
      const event=actors.length===0?listener?.event:undefined;
      const hint=lookup(callback?.definition,event);
      actors.push({owner:n.name,via:n.to?.name,role:'listener-owner',action:'remove-listener',
        event,callback:location(callback?.definition),...hint});
    }
    if(source){
      const next=path[i+1],callback=path.slice(i+1).find(v=>v.type==='closure');
      if(!callback)continue;
      const event=next.to?.type==='property'?eventName(next.to.name):undefined;
      const hint=lookup(callback.definition,event);
      actors.push({owner:n.name,via:n.to.name,role:'emitter',action:'unsubscribe-and-dispose',
        event,callback:location(callback.definition),...hint});
    }
  }
  if(!actors.length||actors[0].role!=='listener-owner')return;
  const info={basis:'observed-strong-path',level:'responsibility-hint',
    root:target?.name,listener,listenerLimited:!!ledger?.limited,
    wrapper:path[first].id,actors:actors.slice(0,4),target:path.at(-1).name};
  return info;
}

export function attachResponsibilities(rows,ledger,base){
  const lookup=registrationSites(base);
  for(const row of rows){
    if(row.status!=='observed-path')continue;
    const result=responsibility(row.path,ledger,lookup);
    if(result)row.responsibility=result;
  }
}
