// Public controls for a pending delivery. No heap IDs or evaluation decisions enter this application.
export function installDesk() {
  const $=id=>document.getElementById(id),hub=$('desk'),reserve=$('reserve');
  const slots=['left','right'],mounted=[],queued=[];
  let profile,focused,inputs,options,pending=Promise.resolve(),corruptSibling=false;
  const key=(who,tag)=>who+'-'+tag;
  async function database(){return new Promise((ok,bad)=>{
    const open=indexedDB.open('deliveries',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('receipts');
    open.onsuccess=()=>ok(open.result);open.onerror=()=>bad(open.error);
  });}
  async function post(who,tag,body){
    const name=key(who,tag);
    if(profile==='download'){
      const url=URL.createObjectURL(new Blob([body],{type:'text/plain'})),a=document.createElement('a');
      a.href=url;a.download=name+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
    }else{
      const db=await database();
      try{await new Promise((ok,bad)=>{const tx=db.transaction('receipts','readwrite');
        tx.objectStore('receipts').put(body,name);tx.oncomplete=ok;tx.onabort=()=>bad(tx.error);});}finally{db.close();}
    }
  }
  class PendingDelivery{
    constructor(who,text){
      this.who=who;this.text=text;
      const fn=options.sharedSite?this.serve:who==='left'?this.left:this.right;
      this.handler=fn.bind(this);hub.addEventListener('deliver-request',this.handler);
      if(options.reserve && who===focused){this.extra=this.readReserve.bind(this);reserve.addEventListener('read-reserve',this.extra);}
    }
    left(e){this.serve(e);}
    right(e){this.serve(e);}
    readReserve(e){e.detail.push(this.text);}
    serve(e){
      const d=e.detail;if(d.who!==this.who)return;
      const text=this.text+(d.kind==='copy'&&corruptSibling?'-changed':'');
      if(d.kind==='preview'){d.result.push(text+'|'+d.tag);return;}
      const body=text+'|'+d.tag;
      if(d.kind==='drain'){
        const deliver=()=>post(this.who,d.tag,options.truncate?body.slice(0,-1):body);
        d.jobs.push((async()=>{
          if(options.defer)queued.push(deliver);else await deliver();
          hub.removeEventListener('deliver-request',this.handler);
          if(options.changePeer)corruptSibling=true;
        })());
      }else d.jobs.push(post(this.who,d.tag,body));
    }
  }
  async function request(who,kind,tag){
    const detail={who,kind,tag,result:[],jobs:[]};hub.dispatchEvent(new CustomEvent('deliver-request',{detail}));
    await Promise.all(detail.jobs);return detail.result;
  }
  for(const who of slots)$('deliver-'+who).onclick=()=>{pending=request(who,'drain','delivery');};
  $('close').onclick=()=>{pending=(async()=>{
    if(options.auto)await request(focused,'drain','delivery');
    $('main').replaceChildren();mounted[slots.indexOf(focused)]=null;
  })();};
  window.desk={
    async setup(cfg){profile=cfg.profile;focused=cfg.focus;inputs=cfg.inputs;options=cfg.options;if(profile==='indexeddb')(await database()).close();},
    mount(){for(const [i,who] of slots.entries()){mounted[i]=new PendingDelivery(who,inputs[who]);
      const panel=document.createElement('section');panel.className='surface';panel.textContent='Pending '+who;$(who===focused?'main':'side').append(panel);}},
    preview:(who,tag)=>request(who,'preview',tag),copy:(who,tag)=>request(who,'copy',tag),
    flush:()=>pending, finish:async()=>{for(const deliver of queued.splice(0))await deliver();},
    reserve(){const got=[];reserve.dispatchEvent(new CustomEvent('read-reserve',{detail:got}));return got;},
    item:who=>mounted[slots.indexOf(who)]
  };
}
