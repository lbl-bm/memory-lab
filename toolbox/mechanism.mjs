import {conditional,edgeAt,referenceIndex} from './edge-search.mjs';

// Do not expose attributes, text, scope numbers or generated per-instance keys.
const label=n=>n.name.match(/^(?:Detached )?<[\w:-]+/)?.[0]?.concat('>')??
  n.name.replace(/ \/ scope @\d+$/,'').slice(0,64);
const field=e=>e.type==='element'||e.type==='internal'&&/^\d+$/.test(e.name)?
  '[]':e.name.replace(/\$[\da-z]{7,}$/i,'$…').slice(0,72);
export const location=s=>s?.file&&s.line?{file:s.file,line:s.line,column:s.column}:null;

export function usable(path){
  return path?.length>1&&new Set(path.map(n=>n.id)).size===path.length&&
    path.slice(0,-1).every(({to},i)=>to?.id===path[i+1].id&&to.type!=='weak'&&!conditional(to.name));
}

// Find a tandem repeat of an entire capture/callback motif. Repeated field
// names alone (e.g. linked lists or framework child pointers) do not qualify.
function history(path){
  const seq=path.slice(0,-1).map((n,i)=>JSON.stringify([
    n.type,label(n),n.to.type,field(n.to),path[i+1].type,label(path[i+1]),location(n.definition)]));
  let best;
  for(let period=2;period<=Math.min(16,seq.length/2);period++){
    let same=0;
    for(let i=period;i<seq.length;i++){
      same=seq[i]===seq[i-period]?same+1:0;
      if(same<period||same+period<=(best?.length??0))continue;
      const start=i-same-period+1;
      const links=path.slice(start,start+period).filter((n,j)=>n.to.type==='context'&&
        path[start+j+1].type==='closure');
      if(!links.length)continue;
      best={start,length:same+period,period,links:links.map(n=>field(n.to))};
    }
  }
  if(!best)return;
  const {start,length,period,links}=best;
  const counts=links.map(key=>path.filter((n,i)=>n.to?.type==='context'&&
    field(n.to)===key&&path[i+1].type==='closure').length);
  return {period,links,counts,depth:Math.floor(length/period),
    callbacks:path.slice(start,start+period).filter(n=>n.type==='closure').map(n=>n.id)};
}

// Retain a compact descriptor even for a long alternative. Project positions
// in the parent process, after the existing single V8 locations pass.
export function mechanism(path,at=referenceIndex(path)){
  if(at<0)return null;
  const owner=path[at],edge=edgeAt(path,at);
  const callback=path.slice(at+1).find(n=>n.type==='closure');
  const captured=path.slice(at+1).find(n=>n.to?.type==='context');
  const via=path.slice(0,at).filter(n=>['property','context'].includes(n.to.type)).slice(-2).map(n=>field(n.to));
  const detached=path.slice(at+1).filter(n=>n.type==='native'&&n.name.startsWith('Detached '));
  const chain=history(path);
  return {holder:{id:owner.id,name:label(owner),via},key:field(owner.to),edge,
    callback:callback?.id,callbackName:callback&&label(callback),capture:captured?field(captured.to):undefined,
    area:[...new Set(detached.map(label))].slice(0,3),history:chain};
}

export function withSites(item,lookup,registrations=[],sites={},writes=[]){
  const {callback,history,...rest}=item;
  const definition=lookup(callback);
  const registration=registrations.find(r=>r.callback===callback);
  const source=registration?.site;
  const write=writes.length===1?writes[0]:null;
  return {...rest,definition:location(definition),registration:location(sites[source]??source),
    registrationKind:registration?.kind,write:location(write?.write),
    history:history&&{...history,callbacks:history.callbacks.map(id=>location(lookup(id)))}};
}

export function summarize(row,sites){
  if(!usable(row.path))return null;
  const item=mechanism(row.path);
  if(!item)return null;
  return withSites(item,id=>row.path.find(n=>n.id===id)?.definition,row.registrations,sites,row.writes);
}
