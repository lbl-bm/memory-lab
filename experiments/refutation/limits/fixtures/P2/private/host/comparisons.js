import {headline,narrow,summary,format} from './presentation.js';

class Preview {
  constructor(key,sheet){
    this.key=key;
    this.sheet=sheet;
    this.controller=new AbortController();
  }
  extract(){
    const {rows,index,info,style}=this.sheet;
    const selected=rows[index];
    const data={
      key:this.key,dimension:info.group.dimension,
      urgent:info.group.urgent,title:selected.title,
      total:selected.total,months:selected.counts.slice()
    };
    return {data,style};
  }
  async render(container){
    const {signal}=this.controller;
    const {data,style}=this.extract();
    const full=summary(style);
    const probe=document.createElement('button');
    probe.className='measure';
    probe.textContent=headline(this.key,data,full);
    container.append(probe);
    try{
      await new Promise(done=>requestAnimationFrame(()=>done()));
      if(signal.aborted)return;
      const fits=probe.offsetWidth<=container.clientWidth;
      return {data,style:fits?full:narrow(style)};
    }finally{
      probe.remove();
    }
  }
}

export class Comparisons {
  constructor(list,detail){
    this.list=list;
    this.detail=detail;
    this.entries=new Map();
    this.jobs=new Map();
    list.addEventListener('click',event=>{
      const key=event.target.closest('button')?.dataset.key;
      if(key)this.show(key);
    });
  }
  show(key){
    const {data,style}=this.entries.get(key);
    const values=data.months.map(value=>format(style,value));
    this.detail.textContent=values.join(' + ')+' = '+format(style,data.total);
    this.detail.style.color=style.highlight;
    this.detail.dataset.key=key;
  }
  async publish(sheet){
    const key=sheet.number.toString();
    this.jobs.get(key)?.controller.abort();
    const job=new Preview(key,sheet);
    this.jobs.set(key,job);
    try{
      const result=await job.render(this.list);
      if(!result||this.jobs.get(key)!==job)return;
      this.entries.set(key,result);
      this.refresh();
      this.show(key);
    }finally{
      if(this.jobs.get(key)===job)this.jobs.delete(key);
    }
  }
  refresh(){
    const items=[];
    for(const [key,{data,style}] of this.entries){
      const item=document.createElement('button');
      item.dataset.key=key;
      item.textContent=headline(key,data,style);
      item.style.color=style.highlight;
      items.push(item);
    }
    this.list.replaceChildren(...items);
  }
}
