import {draw} from './waves.js';

export class Strip {
  input=new AbortController();
  constructor(name,mix,services){
    this.name=name;
    this.mix=mix;
    this.services=services;
    this.surface=services.waves.take();
    this.root=document.createElement('section');
    this.root.id=name;
    this.root.innerHTML=`
      <header><strong>${name==='main'?'主轨':'对照轨'}</strong><output></output></header>
      <footer>
        <button class="boost">增益 +25%</button>
        <button class="fade">尾部淡出</button>
        <button class="undo">撤销</button>
      </footer>`;
    this.root.querySelector('header').after(this.surface);
    const {signal}=this.input;
    const listen=(target,handler)=>target.addEventListener('click',handler,{signal});
    listen(this.surface,event=>services.transport.seek(event.offsetX*100/this.surface.clientWidth));
    listen(this.root.querySelector('.boost'),()=>this.change({gain:Math.min(200,mix.gain+25)}));
    listen(this.root.querySelector('.fade'),()=>this.change({fade:mix.fade?0:40}));
    listen(this.root.querySelector('.undo'),()=>services.edits.undo(mix));
    services.transport.follow(name,position=>this.paint(position),signal);
  }

  change({gain=this.mix.gain,fade=this.mix.fade}){
    this.services.edits.commit(this.mix,value=>this.restore(value),{gain,fade});
  }
  restore({gain,fade}){
    Object.assign(this.mix,{gain,fade});
    this.paint(this.services.transport.position);
  }
  paint(position){
    const {gain,fade}=this.mix;
    this.root.querySelector('output').textContent='增益 '+gain+'% · 淡出 '+fade+'% · 游标 '+position+'%';
    this.root.querySelector('.undo').disabled=!this.services.edits.available(this.mix);
    this.root.querySelector('.boost').disabled=gain>=200;
    draw(this.surface,this.mix,position);
  }
  detach(){
    this.input.abort();
    this.root.remove();
  }
}
