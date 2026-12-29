export class Transport {
  position=0;
  sinks=new Map();

  follow(name,render,signal){
    this.sinks.set(name,render);
    signal.addEventListener('abort',()=>{
      if(this.sinks.get(name)===render)this.sinks.delete(name);
    },{once:true});
    render(this.position);
  }

  seek(value){
    this.position=Math.max(0,Math.min(100,Math.round(value)));
    for(const render of this.sinks.values())render(this.position);
  }
}
