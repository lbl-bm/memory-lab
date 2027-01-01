// Development only. Escaped listeners, a plain queue and two benign lifetimes.
const callbacks=new WeakMap();
const bus={
  on(type,fn){
    function relay(event){fn(event);}
    callbacks.set(fn,relay);
    document.addEventListener(type,relay);
  },
  off(type,fn){document.removeEventListener(type,callbacks.get(fn));}
};
class Gesture {
  constructor(owner){
    this.owner=owner;
    this.handle=()=>this.owner.dispatch();
  }
  mount(){
    bus.on('wheel',this.handle);
  }
  dispose(){
    bus.off('wheel',this.handle);
  }
}
class View {
  constructor(){this.input=new Gesture(this);}
  subscribe(event,fn){this.events={[event]:{fn}};}
  dispatch(){this.events.change.fn();}
}
class Page {
  constructor(){
    this.view=new View();
    this.view.subscribe('change',()=>this.repaint());
    this.view.input.mount();
  }
  repaint(){this.draws=(this.draws??0)+1;}
}
let page=null;
const mailbox={current:null},vault={open:null},lease={current:null},free=[{}];
const journal=new Set(),archive=globalThis.queue=[];
const unrelated={get ignored(){throw Error('Do not invoke getters');}};
globalThis.lab={services:()=>new Map(Object.entries({mailbox,page,vault,journal,lease,unrelated}))};
globalThis.enter=()=>{
  page=new Page();
  mailbox.current={};
  lease.current=free.pop();
  vault.open={};
};
globalThis.leave=()=>{
  archive.push(mailbox.current);
  journal.add(vault.open);
  free.push(lease.current);
  mailbox.current=vault.open=lease.current=page=null;
};
globalThis.ready=()=>page===null&&free.length===1&&journal.size===archive.length;
