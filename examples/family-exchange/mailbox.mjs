// A public mailbox operation finishes when its port receives the committed archive acknowledgment.
export function installMailbox(){
  const node=id=>document.getElementById(id),hub=node('desk'),backup=node('reserve');
  const displayed=new Map(),backlog={},constructors=[];
  let focus,inputs,options,last=Promise.resolve();
  const slots=['left','right'];
  async function openArchive(){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('deliveries',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('receipts');
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
  }
  function archive(key,body){
    return new Promise((resolve,reject)=>{
      const {port1,port2}=new MessageChannel();
      function close(){port1.onmessage=null;port2.onmessage=null;port1.close();port2.close();}
      port1.onmessage=e=>{close();if(e.data===key)resolve();else reject(Error('Archive did not acknowledge the request'));};
      port2.onmessage=async e=>{
        let db;
        try{
          db=await openArchive();const tx=db.transaction('receipts','readwrite');
          const committed=new Promise((ok,bad)=>{tx.oncomplete=ok;tx.onabort=()=>bad(tx.error);});
          tx.objectStore('receipts').put(e.data.body,e.data.key);await committed;port2.postMessage(e.data.key);
        }catch(error){close();reject(error);}finally{db?.close();}
      };
      port1.postMessage({key,body});
    });
  }
  let changedPeer=false;
  class Mailbox{
    constructor(lane){
      this.lane=lane;this.payload=inputs[lane];
      this.handle=(options.sharedSite?this.receive:lane==='left'?this.onLeft:this.onRight).bind(this);
      hub.addEventListener('deliver-mail',this.handle);
      if(options.reserve&&lane===focus){this.read=this.inspect.bind(this);backup.addEventListener('inspect-mail',this.read);}
    }
    onLeft(e){this.receive(e);}
    onRight(e){this.receive(e);}
    inspect(e){e.detail.push(this.payload);}
    receive(event){
      const msg=event.detail;if(msg.lane!==this.lane)return;
      const expected=this.payload+'|'+msg.tag;
      if(msg.mode==='preview'){msg.replies.push(expected);return;}
      const body=msg.mode==='copy'&&changedPeer?expected+'-changed':msg.mode==='drain'&&options.truncate?expected.slice(0,-1):expected;
      msg.jobs.push(archive(this.lane+'-'+msg.tag,body).then(()=>{
        if(msg.mode==='drain'){hub.removeEventListener('deliver-mail',this.handle);if(options.changePeer)changedPeer=true;}
      }));
    }
  }
  async function request(lane,mode,tag){
    const msg={lane,mode,tag,replies:[],jobs:[]};hub.dispatchEvent(new CustomEvent('deliver-mail',{detail:msg}));await Promise.all(msg.jobs);return msg.replies;
  }
  async function step(phase){
    if(!options.pressure||phase>3)return;
    if(phase===1){
      await Promise.all(constructors.map(async (Ticket,i)=>{
        const store=backlog['lane'+i],key='closed-'+i;
        store.ack=new Ticket(key);
        await archive(key,inputs[focus]+'|ack-'+i);
        if(options.cleanBacklog)delete store.ack;
      }));
    }else for(const [i,Ticket] of constructors.entries()){
      const store=backlog['lane'+i];for(let j=0;j<4+i;j++){const key='p'+phase+'-'+j;store[key]=new Ticket(key);}
    }
  }
  for(const lane of slots)node('deliver-'+lane).onclick=()=>{last=request(lane,'drain','delivery');};
  node('close').onclick=()=>{last=(async()=>{if(options.auto)await request(focus,'drain','delivery');displayed.delete(focus);node('main').replaceChildren();})();};
  window.desk={
    async setup(cfg){focus=cfg.focus;inputs=cfg.inputs;options=cfg.options;(await openArchive()).close();
      if(options.pressure)for(let i=0;i<20;i++){constructors.push(class Ticket{constructor(key){this.key=key;}});backlog['lane'+i]={};}},
    mount(){for(const lane of slots){displayed.set(lane,new Mailbox(lane));const el=document.createElement('section');el.className='surface';el.textContent=lane+' mailbox';node(lane===focus?'main':'side').append(el);}},
    preview:(lane,tag)=>request(lane,'preview',tag),copy:(lane,tag)=>request(lane,'copy',tag),flush:()=>last,
    reserve(){const rows=[];backup.dispatchEvent(new CustomEvent('inspect-mail',{detail:rows}));return rows;},
    step,backlog,item:lane=>displayed.get(lane)
  };
}
