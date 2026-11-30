// Separate public lifecycle form. The ordinary event has a real cancelable response.
export function installExplicit() {
  const config=window.settings,byId=id=>document.getElementById(id);
  const sideButton=byId('side-events'),savedButton=byId('saved'),live=[];
  class Receiver {
    focusedCallback(){return event=>this.respond(event);}
    backgroundCallback(){return event=>this.respond(event);}
    respond(event){event.preventDefault();byId('display').textContent='active';}
  }
  function make(background){
    const widget=new Receiver(), callback=background?widget.backgroundCallback():widget.focusedCallback();
    const owner=background&&config.side?sideButton:document,type=background?'change':'input';
    owner.addEventListener(type,callback);
    const outer=document.createElement('div');outer.className='surface';
    if(!background||config.side)byId(background?'side':'main').append(outer);
    return {widget,callback,owner,type,outer};
  }
  function responds(slot){
    if(!slot)return false;
    return !slot.owner.dispatchEvent(new Event(slot.type,{cancelable:true}));
  }
  byId('open').onclick=()=>{live.push(make(false));if(config.background||config.side)live.push(make(true));};
  byId('exercise').onclick=()=>{byId('primary-value').textContent=responds(live[0])?'active':'';};
  byId('other').onclick=()=>{byId('secondary-value').textContent=responds(live[1])?'active':'';};
  byId('inspect-attachment').onclick=()=>{byId('attachment').textContent=String(Number(responds(live[0])));};
  byId('release').onclick=()=>{
    const slot=live[0];slot.owner.removeEventListener(slot.type,slot.callback);
    byId('remaining').textContent=String(Number(responds(slot)));byId('completion').textContent='done';
  };
  byId('close').onclick=()=>{live[0].outer.remove();live[0]=null;byId('closed').textContent='settled';};
  byId('observe').onclick=()=>{savedButton.disabled=!live.some(Boolean);byId('secondary-value').textContent=responds(live[1])?'active':'';};
  savedButton.onclick=()=>{byId('other-status').textContent='ready';};
  window.mounted=i=>live[i]?.widget;
}
