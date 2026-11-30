export function installControls(){
 const {form,mode}=window.settings,el=id=>document.getElementById(id),live=[],counts=[0,0],binds=[0,0],visits=[];
 const owner=el(form==='media'?'player':'entry-form'),type=form==='media'?'volumechange':'submit';
 const secondaryControls=[el('saved'),el('side-events')];
 let emissions=0,pending=Promise.resolve();
 owner.addEventListener(type,e=>{if(type==='submit')e.preventDefault();emissions++;});
 class Consumer{
  constructor(index){this.index=index;this.bind();}
  bind(){const background=this.index===1;this.callback=(background?this.updateSide:this.updateMain).bind(this);binds[this.index]++;
   owner.addEventListener(type,this.callback,{once:mode==='once'});}
  updateMain(){counts[0]++;if(mode==='once')owner.addEventListener(type,this.callback,{once:true});}
  updateSide(){counts[1]++;}
  release(){owner.removeEventListener(type,this.callback);}
 }
 async function activate(){
  const before=emissions;
  if(form==='media')owner.volume=owner.volume===0.35?0.65:0.35;else owner.requestSubmit();
  for(let i=0;i<30&&before===emissions;i++)await new Promise(done=>requestAnimationFrame(done));
  if(emissions===before)throw Error('Native public event did not arrive');
 }
 async function responds(i){const old=counts[i];await activate();return counts[i]>old;}
 function run(id,fn){el(id).onclick=()=>{pending=pending.then(fn);};}
 function make(i){
  const node=document.createElement('section');node.className='surface';el(i?'side':'main').append(node);
  return {widget:new Consumer(i),node};
 }
 run('open',()=>{live.push(make(0));if(mode==='sibling')live.push(make(1));});
 run('exercise',async()=>{el('primary-value').textContent=await responds(0)?'active':'inactive';});
 run('other',async()=>{el('secondary-value').textContent=live[1]&&await responds(1)?'active':'';});
 run('inspect-attachment',async()=>{el('attachment').textContent=await responds(0)?'1':'0';});
 run('release',async()=>{live[0].widget.release();el('remaining').textContent=await responds(0)?'1':'0';el('completion').textContent='done';});
 run('close',()=>{
  const current=live[0];if(mode==='clean')current.widget.release();
  if(mode==='rebind'){current.widget.release();current.widget.bind();}
  current.node.remove();live[0]=null;for(const button of secondaryControls)button.disabled=!live[1];el('closed').textContent='settled';
 });
 run('observe',async()=>{const primary=await responds(0),side=!!live[1]&&await responds(1);visits.push({primary,side});el('secondary-value').textContent=side?'active':'';});
 window.mounted=i=>live[i]?.widget;window.flushActions=()=>pending;
 window.publicMeasurements=()=>({visits:structuredClone(visits),binds:[...binds],observedEvents:emissions,
  value:form==='media'?owner.volume:el('quantity').value});
}
