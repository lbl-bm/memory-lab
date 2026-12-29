import {StatusCursor} from './status.js';

export class ProofEditor {
  constructor(root,file,paint,transport){
    this.root=root;
    this.file=file;
    this.paint=paint;
    this.status=new StatusCursor(transport,this);
    root.innerHTML='<label></label><textarea rows="2"></textarea><div class="bar"><button class="undo">撤销</button><small></small><output></output></div><blockquote></blockquote>';
    this.body=root.querySelector('textarea');
    this.undo=root.querySelector('.undo');
    this.preview=root.querySelector('blockquote');
    this.output=root.querySelector('output');
    root.querySelector('label').textContent=file.name;
    this.events=new AbortController();
    const options={signal:this.events.signal};
    this.body.addEventListener('input',()=>file.revise(this.body.value),options);
    this.undo.addEventListener('click',()=>file.undo(),options);
    file.readers.add(this);
    this.draw();
  }
  invalidate(){
    this.paint.schedule(this);
  }
  draw(){
    if(this.body.value!==this.file.text)this.body.value=this.file.text;
    this.preview.textContent=this.file.text;
    this.root.querySelector('small').textContent=this.file.text.length+' 字';
    this.undo.disabled=this.body.readOnly||!this.file.versions.length;
  }
  lock(){
    this.body.readOnly=true;
    this.invalidate();
  }
  showReceipt(state,key){
    this.output.textContent=key+' · '+state;
  }
  dispose(){
    this.events.abort();
    this.file.readers.delete(this);
    this.paint.cancel(this);
    this.status.dispose();
    this.root.remove();
  }
}

export class ProofWindow {
  constructor(root,file,{paint,transport,outbox}){
    this.root=root;
    this.outbox=outbox;
    const editor=root.appendChild(document.createElement('article'));
    this.sheet=new ProofEditor(editor,file,paint,transport);
    this.phase='editing';
  }
  send(){
    if(this.phase!=='editing')return;
    this.phase='sending';
    this.sheet.lock();
    this.outbox.enqueue(this.sheet.file,this);
  }
  confirm(request){
    this.sheet.status.follow(request);
    this.phase='sent';
    this.root.dispatchEvent(new Event('sent'));
  }
  close(){
    this.sheet.dispose();
  }
}
