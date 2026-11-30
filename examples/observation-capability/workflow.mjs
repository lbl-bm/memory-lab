// Public actions for a native select with one terminal consumer.
export function installSelect() {
  const {mode}=window.settings, el=id=>document.getElementById(id);
  const owner=document.createElement('select');
  owner.id='chooser'; owner.append(new Option('One','1'),new Option('Two','2'));
  el('entry-form').append(owner);
  let consumer,section,primary=0,background=0,reads=0,actions=0;
  const visits=[];
  function observe(){background++;}
  function objectSubscriber(){
    owner.addEventListener('change',{get handleEvent(){reads++;return observe;}});
  }
  if(mode==='mixed-owner'||mode==='released-mixed')objectSubscriber();
  class Consumer{
    constructor(){this.callback=this.refresh.bind(this);owner.addEventListener('change',this.callback);}
    refresh(){primary++;}
    release(){owner.removeEventListener('change',this.callback);}
  }
  function change(){
    owner.selectedIndex=1-owner.selectedIndex;
    const previous=primary;
    actions++; owner.dispatchEvent(new Event('change',{bubbles:true}));
    return primary!==previous;
  }
  el('open').onclick=()=>{
    if(mode==='later-object')objectSubscriber();
    consumer=new Consumer();section=document.createElement('section');section.className='surface';el('main').append(section);
  };
  el('exercise').onclick=()=>{el('primary-value').textContent=change()?'active':'inactive';};
  el('other').onclick=()=>{el('secondary-value').textContent='';};
  el('inspect-attachment').onclick=()=>{el('attachment').textContent=change()?'1':'0';};
  el('release').onclick=()=>{consumer.release();el('remaining').textContent=change()?'1':'0';el('completion').textContent='done';};
  el('close').onclick=()=>{
    if(mode==='released-function'||mode==='released-mixed')consumer.release();
    consumer=null;section.remove();section=null;el('closed').textContent='settled';
  };
  el('observe').onclick=()=>{visits.push({primary:change()});};
  window.mounted=()=>consumer;
  window.publicMeasurements=()=>({primary,background,reads,actions,visits:[...visits]});
}
