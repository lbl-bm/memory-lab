// Standalone workspace. Its print history, two lookups and two resource
// pools are intentional. The cancelled job list is an unrelated failure.
const cart={row:null}, modal=[null], picker=new Map(), printer={active:null}, view={page:null};
const job={active:null}, log=new Map(), lookups=[], pages=[];
const bins=Array.from({length:5},()=>({counter:0}));
const buffers=Array.from({length:2},()=>({counter:0}));
const services={cart,modal,picker,printer,view,job,log};
globalThis.lab={services:()=>new Map(Object.entries(services))};
const orphan=globalThis.unfinished=[];
let number=0;
const render=data=>()=>data.key;
const host=document.querySelector('main');
host.innerHTML='<button id="choose">Choose</button><button id="return">Return</button><output></output>';
const label=host.querySelector('output');
host.querySelector('#choose').onclick=()=>{
  number++;
  cart.row={key:number};
  modal[0]={key:number};
  picker.set(7,{key:number});
  printer.active=bins.shift();
  view.page=buffers[number%2];
  printer.active.counter++;
  view.page.counter++;
  job.active={key:number};
  label.textContent=String(number);
};
host.querySelector('#return').onclick=()=>{
  log.set(number,cart.row);
  lookups.push(render(modal[0]));
  pages.push(picker.get(7));
  bins.push(printer.active);
  orphan.push(job.active);
  cart.row=modal[0]=printer.active=view.page=job.active=null;
  picker.delete(7);
  label.textContent='';
};
globalThis.inspectLedger=()=>log.size===number&&lookups.length===number&&pages.length===number&&
  [...log].every(([k,v])=>v.key===k&&lookups[k-1]()===k&&pages[k-1].key===k)&&bins.length===5&&
  [bins,buffers].every(list=>list.reduce((n,item)=>n+item.counter,0)===number);
