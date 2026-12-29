export class WaveBank {
  clips=new Map();
  free=[];
  get(id){
    if(!this.clips.has(id)){
      const peaks=Float32Array.from({length:320},(_,i)=>{
        const beat=Math.sin(i*0.42)**2;
        return (0.26+0.37*beat)*(0.68+0.30*Math.cos(i*0.063));
      });
      this.clips.set(id,{id,peaks});
    }
    return this.clips.get(id);
  }
  take(){
    if(this.free.length)return this.free.pop();
    const canvas=document.createElement('canvas');
    canvas.width=640;
    canvas.height=112;
    canvas.title='点击波形定位';
    return canvas;
  }
  park(canvas){
    canvas.remove();
    if(this.free.length<2)this.free.push(canvas);
  }
}

export function draw(canvas,mix,position){
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  ctx.fillStyle='#132236';
  ctx.fillRect(0,0,width,height);
  const step=width/mix.clip.peaks.length;
  for(let i=0;i<mix.clip.peaks.length;i++){
    const size=Math.max(1,Math.round(mix.level(i)*(height-8)/2));
    ctx.fillStyle=i*step<width*position/100?'#ffc06b':'#4ad8c7';
    ctx.fillRect(i*step,height/2-size,step-0.5,2*size);
  }
  ctx.fillStyle='#fff';
  ctx.fillRect(Math.min(width-2,width*position/100),0,2,height);
}
