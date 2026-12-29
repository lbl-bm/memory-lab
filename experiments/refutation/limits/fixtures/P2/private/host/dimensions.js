export class Layout {
  constructor(){
    this.axes={
      rows:{dimension:'depot',urgent:false},
      columns:{dimension:'period',unit:'件'}
    };
    this.revision=0;
  }
  apply(patch){
    const next={...this.axes};
    for(const axis of Object.keys(patch))Object.assign(next[axis],patch[axis]);
    this.axes=next;
    this.revision++;
  }
  slice(){
    const {rows,columns}=this.axes;
    return {version:this.revision,group:rows,measure:columns};
  }
}

export class Directory {
  constructor(){
    this.bands=new Map();
  }
  address(info){
    return [info.group.dimension,info.measure.dimension].join('.');
  }
  install(port){
    const key=this.address(port.info);
    if(!this.bands.has(key))this.bands.set(key,new Map());
    this.bands.get(key).set(port.token,port);
  }
  remove(port){
    const key=this.address(port.info);
    const band=this.bands.get(key);
    if(band?.get(port.token)!==port)return;
    band.delete(port.token);
    if(!band.size)this.bands.delete(key);
  }
  replace(current,next){
    if(current)this.remove(current);
    this.install(next);
    return next;
  }
  focus(info,id){
    const band=this.bands.get(this.address(info));
    if(!band)return;
    for(const {sheet} of band.values()){
      if(sheet.mounted)sheet.locate(id);
    }
  }
}
