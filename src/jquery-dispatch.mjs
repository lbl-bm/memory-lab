import { createHash } from 'node:crypto';

// Positions are UTF-16 offsets in the pinned official minified file, observed in
// the supported V8 profile. They authenticate code identity, not retaining edges.
const integrity = '/JqT3SQfawRcv/BIHPThkBvs0OEvtFFmqPF/lYI/Cxo=';
const length = 87533;
const ranges = { eventHandle: [38014,38120], dispatch: [39502,40263], handlers: [40281,40736], fix: [41082,41125] };
const profile = 'jquery-3.7.1-direct-events';
const maxRecords = 256;

export function jquery371(view) {
  const { slot, type, name, id, namedCount, elements, edge } = view;
  const sources = new Map();
  const text = n => n !== null && type(n)==='string' ? name(n) : null;
  const numeric = n => n !== null && type(n)==='number' ? text(slot(n,'internal','value')) : null;
  const context = n => n!==null && type(n)==='object' && /^system \/ Context(?: \/ scope @\d+)?$/.test(name(n));
  function exactSource(script) {
    if(sources.has(script))return sources.get(script);
    const body=text(slot(script,'internal','source'));
    const ok=body!==null && body.length>=length && body.length<=length+180 &&
      (body.length===length || /^\n\/\/# sourceURL=[a-zA-Z0-9.:/_-]{1,150}$/.test(body.slice(length))) &&
      createHash('sha256').update(body.slice(0,length)).digest('base64')===integrity;
    sources.set(script,ok);return ok;
  }
  function functionScript(fn, range, field = null) {
    if(fn===null || type(fn)!=='closure')return null;
    const shared=slot(fn,'internal','shared');
    if(shared===null || type(shared)!=='code')return null;
    const tag='system / SharedFunctionInfo';
    if(name(shared)!==tag && (field===null || name(shared)!==tag+' / '+field))return null;
    if(numeric(slot(shared,'internal','start_position'))!==String(range[0]) ||
       numeric(slot(shared,'internal','end_position'))!==String(range[1]))return null;
    const script=slot(shared,'internal','script');
    return script!==null && type(script)==='code' && exactSource(script) ? script : null;
  }
  function hasSpecial(table,event) {
    for(let depth=0;table!==null && depth<3;depth++){
      if(namedCount(table,'property',event)>0)return true;
      table=slot(table,'property','__proto__');
    }
    return table!==null;
  }
  return function expand({owner,fn,entry}){
    if(entry.capture || !/^[A-Za-z][\w-]{0,90}$/.test(entry.type))return null;
    const script=functionScript(fn,ranges.eventHandle);
    if(script===null)return null;
    const env=slot(fn,'internal','context');
    if(!context(env) || slot(env,'context','t')!==owner)return null;
    const factory=slot(env,'internal','previous');
    if(!context(factory))return null;
    const priv=slot(factory,'context','_'), jq=slot(factory,'context','ce');
    if(priv===null || jq===null || type(jq)!=='closure')return null;
    const proto=slot(jq,'property','fn'), eventsApi=slot(jq,'property','event');
    if(text(slot(proto,'property','jquery'))!=='3.7.1' || eventsApi===null)return null;
    for(const field of ['dispatch','handlers','fix']) if(functionScript(slot(eventsApi,'property',field),ranges[field],field)!==script)return null;
    const specials=slot(eventsApi,'property','special');
    if(specials===null || hasSpecial(specials,entry.type))return null;
    const property=text(slot(priv,'property','expando'));
    if(!property || !/^jQuery[0-9]{4,80}$/.test(property))return null;
    const store=slot(owner,'property',property), table=slot(store,'property','events');
    if(store===null || table===null || type(store)!=='object' || type(table)!=='object' || slot(store,'property','handle')!==fn)return null;
    const array=slot(table,'property',entry.type);
    if(array===null || type(array)!=='object' || name(array)!=='Array' || numeric(slot(array,'property','delegateCount'))!=='0')return null;
    const items=elements(array,maxRecords);
    if(!items || !items.length)return null;
    const records=[], objects=new Set();
    for(let i=0;i<items.length;i++){
      const [index,record]=items[i];
      if(index!==i || type(record)!=='object' || objects.has(record))return null;
      objects.add(record);
      const handler=slot(record,'property','handler'), selector=slot(record,'property','selector');
      if(handler===null || type(handler)!=='closure' || selector===null || type(selector)!=='native' || name(selector)!=='undefined' ||
        text(slot(record,'property','type'))!==entry.type || text(slot(record,'property','origType'))!==entry.type)return null;
      records.push({offset:record, fn:handler, recordId:id(record), index, recordEdge:edge(record,handler,'property','handler')});
    }
    return { profile, library:'jQuery',version:'3.7.1',sourceSha256Base64:integrity,scriptId:id(script),
      dispatcherId:id(fn), storeId:id(store),eventsId:id(table),arrayId:id(array),ownerProperty:property,records,
      storage:[edge(owner,store,'property',property),edge(store,table,'property','events'),edge(table,array,'property',entry.type)],
      handleEdge:edge(store,fn,'property','handle') };
  };
}
