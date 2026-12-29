import {Layout} from './dimensions.js';
import {Forecast} from './cube.js';
import {caption,interactive} from './presentation.js';
import {RowWindow} from './window.js';

export class Pivot {
  constructor(root,kind,number,{cube,directory,pool}){
    this.root=root;
    this.kind=kind;
    this.number=number;
    this.cube=cube;
    this.directory=directory;
    this.forecast=new Forecast();
    this.layout=new Layout();
    this.style=interactive(this);
    this.grid=new RowWindow(root.querySelector('.viewport'),pool,this);
    this.token=Symbol(kind);
    this.mounted=true;
    this.update({});
  }
  update(changes){
    this.layout.apply({rows:changes});
    this.info=this.layout.slice();
    const next={sheet:this,token:this.token,info:this.info};
    this.port=this.directory.replace(this.port,next);
    this.index=0;
    this.compute();
  }
  compute(){
    const group=this.info.group;
    this.rows=this.forecast.materialize(this.cube.project(group),group);
    this.root.querySelector('select').value=group.dimension;
    this.root.querySelector('input').checked=group.urgent;
    this.root.querySelector('.count').textContent=this.rows.length+' 组';
    this.root.querySelector('[data-action=undo]').disabled=!this.forecast.undoStack.length;
    this.paint();
  }
  adjust(delta){
    this.forecast.change(this.rows[this.index],delta);
    this.compute();
  }
  undo(){
    this.forecast.undo();
    this.compute();
  }
  select(id){
    this.directory.focus(this.info,id);
  }
  locate(id){
    const position=this.rows.findIndex(row=>row.id===id);
    if(position<0)return;
    this.index=position;
    this.paint();
  }
  paint(){
    const row=this.rows[this.index];
    this.root.querySelector('output').textContent=caption(row,this.style);
    this.grid.reveal(this.index);
  }
  destroy(){
    this.mounted=false;
    this.directory.remove(this.port);
    this.grid.dispose();
  }
}
