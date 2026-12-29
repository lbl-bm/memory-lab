export class Presets {
  recent=[];
  pending=new Map();
  serial=0;

  async store(strip){
    const number=++this.serial;
    const mix=strip.mix.fork();
    this.pending.set(number,strip);
    try{
      const bitmap=await createImageBitmap(strip.surface,{resizeWidth:160,resizeHeight:28});
      const preview=document.createElement('canvas');
      preview.width=bitmap.width;
      preview.height=bitmap.height;
      preview.getContext('2d').drawImage(bitmap,0,0);
      bitmap.close();
      this.recent.unshift({number,mix,preview});
      if(this.recent.length>6)this.recent.pop();
    }finally{
      this.pending.delete(number);
    }
  }

  display(shelf,apply){
    shelf.replaceChildren();
    for(const {number,mix,preview} of this.recent){
      const button=document.createElement('button');
      button.append(preview,'方案 '+number+' · '+mix.gain+'% / '+mix.fade+'%');
      button.onclick=()=>apply(mix);
      shelf.append(button);
    }
  }
}
