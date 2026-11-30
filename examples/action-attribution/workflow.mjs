export function installDisclosure() {
  const {mode}=window.settings;
  const el=id=>document.getElementById(id);
  const owner=el('disclosure'), summary=owner.querySelector('summary'), secondary=el('side-events');
  const hits=[0,0], slots=[], visits=[];
  let chosen=0, pending=Promise.resolve(), emissions=0, secondaryHits=0;
  owner.addEventListener('toggle',()=>{emissions++;});
  const indirect=adapter=>function(){adapter.client.update();};
  class Panel {
    constructor(slot) {
      this.slot=slot;
      this.bind();
      if(mode==='cross') {
        this.secondary=this.onSecondary.bind(this);
        secondary.addEventListener('click',this.secondary);
      }
    }
    bind() {
      if(mode==='indirect') this.listener=indirect({client:this});
      else {
        const method=mode==='collision'?this.update:(this.slot===0?this.onLeft:this.onRight);
        this.listener=method.bind(this);
      }
      owner.addEventListener('toggle',this.listener);
    }
    onLeft(){this.update();}
    onRight(){this.update();}
    update(){hits[this.slot]++;}
    onSecondary(){secondaryHits++;}
    release(){owner.removeEventListener('toggle',this.listener);}
  }
  function command(id,fn){el(id).onclick=()=>{pending=pending.then(fn);};}
  async function toggle(){
    const before=emissions, old=owner.open;
    summary.click();
    for(let i=0;i<30 && emissions===before;i++) await new Promise(done=>requestAnimationFrame(done));
    if(owner.open===old || emissions!==before+1) throw Error('A native disclosure toggle was not delivered exactly once');
  }
  async function responds(slot){
    const before=hits[slot]; await toggle(); return hits[slot]>before;
  }
  const paired=['two','collision','clean-two'].includes(mode);
  function mount(slot,region){
    const node=document.createElement('section');node.className='surface';node.textContent=slot?'Right panel':'Left panel';
    el(region).append(node);
    return {panel:new Panel(slot),node};
  }
  command('choose-left',()=>{chosen=0;});command('choose-right',()=>{chosen=1;});
  command('open',()=>{
    slots.push(mount(chosen,'main'));
    if(paired)slots.push(mount(1-chosen,'side'));
  });
  command('exercise',async()=>{el('primary-value').textContent=await responds(chosen)?'active':'inactive';});
  command('other',async()=>{el('secondary-value').textContent=paired && await responds(1-chosen)?'active':'';});
  command('inspect-attachment',async()=>{el('attachment').textContent=await responds(chosen)?'1':'0';});
  command('release',async()=>{
    slots[0].panel.release();
    el('remaining').textContent=await responds(chosen)?'1':'0';el('completion').textContent='done';
  });
  command('close',()=>{
    const current=slots[0];
    if(mode==='clean'||mode==='clean-two')current.panel.release();
    if(mode==='rebind'){current.panel.release();current.panel.bind();}
    current.node.remove();slots[0]=null;el('closed').textContent='settled';
  });
  command('observe',async()=>{
    const primary=await responds(chosen), side=paired && await responds(1-chosen);
    const before=secondaryHits;if(mode==='cross')secondary.click();
    visits.push({primary,side,secondary:secondaryHits>before});
    el('secondary-value').textContent=side?'active':'';
  });
  window.mounted=i=>slots[i]?.panel;
  window.flushActions=()=>pending;
  window.publicMeasurements=()=>({visits:structuredClone(visits),focus:chosen,emissions,secondaryHits});
}
