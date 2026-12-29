export class Mix {
  constructor(clip,gain=100,fade=0){
    this.clip=clip;
    this.gain=gain;
    this.fade=fade;
  }
  fork(){
    return new Mix(this.clip,this.gain,this.fade);
  }
  level(frame){
    const progress=frame/(this.clip.peaks.length-1);
    const tail=this.fade?Math.min(1,(1-progress)*100/this.fade):1;
    return Math.min(1,this.clip.peaks[frame]*tail*this.gain/100);
  }
}

export class EditLog {
  stacks=new WeakMap();
  commit(model,apply,next){
    const previous=model.fork();
    let stack=this.stacks.get(model);
    if(!stack)this.stacks.set(model,stack=[]);
    stack.push(()=>apply(previous));
    if(stack.length>24)stack.shift();
    apply(next);
  }
  undo(model){
    this.stacks.get(model)?.pop()?.();
  }
  available(model){
    return !!this.stacks.get(model)?.length;
  }
}
