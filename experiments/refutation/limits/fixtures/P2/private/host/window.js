import {activate,format} from './presentation.js';

class Strip {
  constructor(){
    this.node=document.createElement('tr');
    this.fields=Array.from({length:5},()=>this.node.insertCell());
    this.button=document.createElement('button');
    this.fields[0].append(this.button);
    this.button.onclick=()=>activate(this.rule,this.record.id);
  }
  write(record,rule,active,top){
    this.rule=rule;
    this.record=record;
    this.node.style.transform='translateY('+top+'px)';
    this.node.classList.toggle('selected',active);
    this.button.textContent=record.title;
    this.button.setAttribute('aria-pressed',String(active));
    record.counts.forEach((n,i)=>this.fields[i+1].textContent=n);
    this.fields[4].textContent=format(rule,record.total);
    this.fields[4].style.color=rule.highlight;
  }
  clear(){
    this.rule=this.record=null;
    this.node.remove();
  }
}

export class Reuse {
  constructor(){
    this.idle=[];
    this.inUse=new Map();
  }
  checkout(sheet,amount){
    const slots=Array.from({length:amount},()=>this.idle.pop()??new Strip());
    this.inUse.set(sheet,slots);
    return slots;
  }
  release(sheet){
    const slots=this.inUse.get(sheet);
    this.inUse.delete(sheet);
    for(const strip of slots){
      strip.clear();
      this.idle.push(strip);
    }
  }
}

const height=34;
export class RowWindow {
  constructor(viewport,pool,sheet){
    this.element=viewport;
    this.body=viewport.querySelector('tbody');
    this.pool=pool;
    this.sheet=sheet;
    this.size=viewport.clientHeight/height;
    this.slots=pool.checkout(sheet,this.size+1);
    this.body.replaceChildren(...this.slots.map(slot=>slot.node));
    this.element.onscroll=()=>this.paint();
  }
  page(){
    this.element.scrollTop+=this.size*height;
    this.paint();
  }
  reveal(index){
    const first=Math.floor(this.element.scrollTop/height);
    if(index<first||index>=first+this.size)this.element.scrollTop=index*height;
    this.paint();
  }
  paint(){
    const {rows,index,style}=this.sheet;
    this.body.style.height=rows.length*height+'px';
    const first=Math.floor(this.element.scrollTop/height);
    this.slots.forEach((slot,n)=>{
      const i=first+n;
      slot.node.hidden=i>=rows.length;
      if(i<rows.length)slot.write(rows[i],style,i===index,i*height);
    });
  }
  dispose(){
    this.element.onscroll=null;
    this.pool.release(this.sheet);
    this.slots=[];
    this.body.style.height='';
    this.element.scrollTop=0;
  }
}
