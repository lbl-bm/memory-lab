export class Edition {
  constructor(name,text){
    this.name=name;
    this.text=text;
    this.versions=[];
    this.readers=new Set();
  }
  revise(text){
    if(text===this.text)return;
    this.versions.push(this.text);
    this.write(text);
  }
  undo(){
    if(this.versions.length)this.write(this.versions.pop());
  }
  write(text){
    this.text=text;
    for(const view of this.readers)view.invalidate();
  }
  snapshot(){
    return Object.freeze({name:this.name,text:this.text});
  }
}

export class Library {
  constructor(){
    this.files=new Map();
    this.issues=new Map();
    this.recent=new Map();
  }
  create(name,text){
    const file=new Edition(name,text);
    this.files.set(name,file);
    return file;
  }
  publish(code,copy){
    this.issues.set(code,copy);
    this.recent.set(code,this.files.get(copy.name));
    if(this.recent.size>3)this.recent.delete(this.recent.keys().next().value);
    this.files.delete(copy.name);
  }
  original(code){
    const file=this.recent.get(code);
    return file?.versions[0]??file?.text;
  }
}

export class PaintQueue {
  constructor(){
    this.views=new Set();
  }
  schedule(view){
    if(!this.views.size)queueMicrotask(()=>this.flush());
    this.views.add(view);
  }
  flush(){
    const pending=[...this.views];
    this.views.clear();
    for(const view of pending)view.draw();
  }
  cancel(view){
    this.views.delete(view);
  }
}
