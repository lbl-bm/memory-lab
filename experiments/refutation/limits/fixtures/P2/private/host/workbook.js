import {Pivot} from './pivot.js';

export class Commands {
  constructor(){
    this.panels=new Map();
    this.watches=new WeakMap();
  }
  attach(root,sheet){
    const signal=new AbortController();
    this.watches.set(root,signal);
    this.panels.set(root,sheet);
    for(const event of ['click','change']){
      root.addEventListener(event,this,{signal:signal.signal});
    }
  }
  handleEvent(event){
    const sheet=this.panels.get(event.currentTarget);
    const control=event.target.closest('[data-action]');
    if(!control||!sheet?.mounted)return;
    const action=control.dataset.action;
    if(event.type==='change'){
      if(action==='group')sheet.update({dimension:control.value});
      if(action==='filter')sheet.update({urgent:control.checked});
      return;
    }
    if(action==='adjust')sheet.adjust(10);
    if(action==='undo')sheet.undo();
    if(action==='page')sheet.grid.page();
  }
  detach(root){
    this.watches.get(root).abort();
    this.panels.delete(root);
    this.watches.delete(root);
  }
}

export class Workbook {
  constructor(services){
    this.services=services;
    this.workspaces=new Map();
    this.serial=0;
  }
  mount(kind,element){
    const number=kind==='trial'?++this.serial:0;
    element.hidden=false;
    const report=new Pivot(element,kind,number,this.services);
    this.services.commands.attach(element,report);
    this.workspaces.set(kind,{report,element});
    return number;
  }
  async save(kind){
    const {report,element}=this.workspaces.get(kind);
    const delivery=this.services.comparisons.publish(report);
    this.services.commands.detach(element);
    report.destroy();
    this.workspaces.delete(kind);
    element.hidden=true;
    await delivery;
  }
}
