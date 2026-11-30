// The same application bytes run for every case. Driver decisions and labels stay outside.
export function workspaceApplication(kind){
  const indexed=kind==='svg',screen=document.getElementById('screen');
  const keys=indexed?[0,1,2]:['west','east','aux'];
  const current=indexed?[]:{},service=indexed?[]:{},homes=keys.map(()=>({}));
  keys.forEach((k,i)=>{current[k]=homes[i];});
  const view={current,service};
  Object.defineProperty(window,'workspace',{value:view});
  class SvgPanel{
    constructor(){
      this.tile=document.createElementNS('http://www.w3.org/2000/svg','rect');
      this.tile.setAttribute('height','20');this.tile.setAttribute('width','30');
      this.frame=0;
    }
    async use(){
      this.frame++;this.tile.setAttribute('width',String(30+this.frame));
      return this.tile.isConnected&&this.tile.getBBox().width===30+this.frame;
    }
    mount(){screen.append(this.tile);}
    leave(){this.tile.remove();}
    dispose(){this.leave();}
  }
  class Mailbox{
    constructor(){this.channel=new MessageChannel();this.tick=0;}
    mount(){screen.textContent='connected';}
    leave(){screen.textContent='closed';}
    async use(){
      const n=++this.tick,{port1,port2}=this.channel;
      const v=await new Promise(resolve=>{
        port1.onmessage=e=>{port1.onmessage=null;resolve(e.data);};
        port2.postMessage(n);
      });
      screen.textContent=String(v);return n===v;
    }
    dispose(){this.channel.port1.close();this.channel.port2.close();}
  }
  let weak=null;
  window.openWork=async n=>{
    const responses=[];for(let i=0;i<n;i++){const item=indexed?new SvgPanel():new Mailbox();item.mount();current[keys[i]]=item;service[keys[i]]=item;responses.push(await item.use());}return responses;
  };
  window.selectedWork=i=>current[keys[i]];
  window.closeWork=({retain,restore,keepThird,weakFirst})=>{
    for(const i of [0,1]){
      const k=keys[i],old=current[k];old.leave();
      current[k]=i===0&&!restore?{}:homes[i];
      if(i===0&&weakFirst)weak=new WeakRef(old);
      if(i!==0||!retain){delete service[k];old.dispose();}
    }
    return {restored:[current[keys[0]]===homes[0],current[keys[1]]===homes[1]],keepThird,
      membership:keys.map(k=>Object.hasOwn(service,k))};
  };
  window.publicCheck=async third=>({third:third?await current[keys[2]].use():null,
    returned:[0,1].map(i=>current[keys[i]]===homes[i]),membership:keys.map(k=>Object.hasOwn(service,k))});
  window.resumeFirst=async()=>{const item=service[keys[0]];if(!item)return false;current[keys[0]]=item;item.mount();return await item.use();};
  window.weakAfter=()=>!!weak?.deref();
}
