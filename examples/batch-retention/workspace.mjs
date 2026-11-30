// Instrument only this local workload. Its storage and both consumers are ordinary application code.
export function workspace(kind) {
  class Ticket { constructor(sequence,lane) { this.sequence=sequence; this.value=(sequence+9)*7+lane; } }
  const root={left:{},right:{}}, lanes=[root.left,root.right], host=document.createElement('div');
  document.body.append(host);
  let sent=0,completed=0,inflight=0,resolveRound=null;
  function deliver(round,lane) {
    lanes[lane]['cell'+round]=new Ticket(round,lane);
    completed++;inflight--;
    if(!inflight && resolveRound){const done=resolveRound;resolveRound=null;done();}
  }
  let submit;
  if(kind==='channel'){
    const pair=new MessageChannel();pair.port1.onmessage=e=>deliver(...e.data);
    submit=(r,l)=>pair.port2.postMessage([r,l]);
  }else{
    const observer=new MutationObserver(records=>{
      for(const change of records)for(const n of change.addedNodes)deliver(Number(n.dataset.r),Number(n.dataset.l));
    });
    observer.observe(host,{childList:true});
    submit=(r,l)=>{const el=document.createElement('i');el.dataset.r=r;el.dataset.l=l;host.append(el);};
  }
  function run(r) {
    if(inflight)throw Error('overlapping operations');
    sent+=2;inflight+=2;
    return new Promise(resolve=>{resolveRound=resolve;submit(r,0);submit(r,1);});
  }
  function read(lane) {
    const values=Object.values(lanes[lane]),sum=values.reduce((n,x)=>n+x.value,0);
    document.querySelector('output').textContent=String(sum);
    return {count:values.length,sum,rendered:Number(document.querySelector('output').textContent)};
  }
  function clear(lane) {for(const name of Object.keys(lanes[lane]))delete lanes[lane][name];}
  function trim(lane,min) {for(const [name,item] of Object.entries(lanes[lane]))if(item.sequence<min)delete lanes[lane][name];}
  function seed(){for(let j=1;j<=4;j++)root.left['seed'+j]=new Ticket(-j,0);}
  function replace(j){delete root.left['seed'+j];}
  async function fence(){
    const before=[sent,completed,inflight];let taskAcks=0,frames=0;
    await new Promise(done=>{const p=new MessageChannel();p.port1.onmessage=()=>{
      taskAcks++;p.port1.close();p.port2.close();done();};p.port2.postMessage(1);});
    await new Promise(done=>requestAnimationFrame(()=>{frames++;requestAnimationFrame(()=>{frames++;done();});}));
    return {before,after:[sent,completed,inflight],taskAcks,frames};
  }
  return {root,run,read,clear,trim,seed,replace,fence,state:()=>[sent,completed,inflight],
    item:(lane,r)=>lanes[lane]['cell'+r]??null};
}
