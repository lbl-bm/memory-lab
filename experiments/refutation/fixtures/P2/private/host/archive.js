import {StatusCursor} from './status.js';

class DispatchRow {
  constructor(root,copy,transport){
    this.copy=copy;
    this.node=root.appendChild(document.createElement('li'));
    this.node.innerHTML='<b></b><span></span><output></output>';
    this.node.querySelector('b').textContent=copy.name;
    this.node.querySelector('span').textContent=copy.text;
    this.cursor=new StatusCursor(transport,this);
  }
  showReceipt(state,key){
    this.node.querySelector('output').textContent=key+' · '+state;
  }
}

export class Archive {
  constructor(root,transport){
    this.root=root;
    this.transport=transport;
    this.rows=new Map();
  }
  append(request,copy){
    const row=new DispatchRow(this.root,copy,this.transport);
    this.rows.set(request,row);
    row.cursor.follow(request);
  }
  dismiss(request){
    const row=this.rows.get(request);
    row.cursor.dispose();
    row.node.remove();
    this.rows.delete(request);
  }
}
