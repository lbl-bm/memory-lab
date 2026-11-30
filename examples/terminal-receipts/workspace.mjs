// Both application builds expose the same public workspace operations. All active
// and parked uses of the local protocol acquire a browser-managed shared lock.
export function workspace(kind,leases) {
  const scope=[{key:crypto.randomUUID()},{key:crypto.randomUUID()}],keys=['left','right'];
  const table={left:null,right:null},external={item:null},state=scope.map(()=>({events:0,writes:0,closed:0}));
  const bus=scope.map(()=>new EventTarget());
  class Entry {constructor(s,handle){this.scope=s;this.handle=handle;this.text='working output';}}
  function make(i){
    const stats=state[i];
    if(kind==='abort'){
      const handle=new AbortController();
      bus[i].addEventListener('work',()=>{stats.events++;},{signal:handle.signal});
      return new Entry(scope[i],handle);
    }
    const writer=new WritableStream({write(){stats.writes++;},close(){stats.closed++;}}).getWriter();
    return new Entry(scope[i],writer);
  }
  return {table,scope,async open(i){await leases.use(scope[i],'view');table[keys[i]]=make(i);},
    item(i){return table[keys[i]];},handle(i){return table[keys[i]].handle;},
    async work(i){if(!leases.has(scope[i],'view'))return false;const old=state[i].events+state[i].writes;
      if(kind==='abort')bus[i].dispatchEvent(new Event('work'));else await table[keys[i]].handle.write('ordinary user output');
      return state[i].events+state[i].writes===old+1;},
    async peer(i){await leases.use(scope[i],'export');},
    pin(i){external.item=table[keys[i]];},
    output(i,route){let entry;if(route==='external')entry=external.item;
      else if(leases.has(scope[i],'export'))entry=table[keys[i]];
      if(!entry)return false;document.querySelector('output').textContent=entry.text;return document.querySelector('output').textContent==='working output';},
    async retire(i){return leases.retire(scope[i]);},async enqueue(i){return leases.queue(scope[i]);},async admit(i){return leases.admitQueued(scope[i]);},
    erase(i){table[keys[i]]=null;},async rebind(i){await leases.reopen(scope[i]);await this.open(i);},
    nativeEffect(i){if(kind==='stream')return {sinkCloses:state[i].closed};
      const n=state[i].events;bus[i].dispatchEvent(new Event('work'));return {delivered:state[i].events-n};}
  };
}
