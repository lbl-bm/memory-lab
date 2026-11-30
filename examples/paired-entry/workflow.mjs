// Public browser actions. The numeric chart registry is read by the separate external scorer only.
export function install() {
  const cfg = window.settings, by = id => document.getElementById(id);
  const park = by('parking').content;
  const canvases = [by('primary-canvas'),by('sibling-canvas')];
  const controls = [by('transport'),by('side-events')], saved = by('saved');
  const live = [];
  const surface = where => { const el=document.createElement('section');el.className='surface';by(where).append(el);return el; };
  for (const c of canvases) park.append(c);
  function pixels(canvas) {
    const p=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let ink=0, hash=2166136261;
    for(let i=0;i<p.length;i+=4){if(p[i+3]&&p[i]>80&&p[i]>p[i+2]*1.4)ink++;for(let j=0;j<4;j++)hash=Math.imul(hash^p[i+j],16777619)>>>0;}
    return {ink,hash};
  }
  function draw(chart) {
    const canvas=chart.canvas, before=pixels(canvas);
    const data=chart.data.datasets[0].data;
    data[0]=data[0]===2?7:2; chart.update('none');
    const after=pixels(canvas);
    return {before,after,changed:before.ink>0&&after.ink>0&&before.hash!==after.hash};
  }
  class Transport {
    constructor(owner,event) {this.owner=owner;this.event=event;this.callback=this.play.bind(this);owner.addEventListener(event,this.callback);}
    play(e) {e.preventDefault();by('display').textContent='playing';}
    stop() {this.owner.removeEventListener(this.event,this.callback);}
    inspect(){by('saved-state').textContent='available';}
  }
  const signal = slot => !slot.widget.owner.dispatchEvent(new KeyboardEvent(slot.widget.event,{key:' ',cancelable:true}));
  function open(i) {
    const region=i?'side':'main', outer=surface(region);
    if(cfg.form==='chart'){
      const canvas=canvases[i];outer.append(canvas);
      const widget=new Chart(canvas,{type:'bar',data:{labels:['a','b','c'],datasets:[{data:[2,5,3],backgroundColor:'#ef392b'}]},
        options:{responsive:false,animation:false,devicePixelRatio:1,plugins:{legend:{display:false},tooltip:{enabled:false}},
          scales:{x:{display:false},y:{display:false,min:0,max:8}}}});
      return {outer,widget};
    }
    const owner=cfg.mode==='same-owner'?controls[0]:controls[i],kind=i?'keyup':'keydown';
    return {outer,widget:new Transport(owner,kind)};
  }
  const active = slot => cfg.form==='chart'?Chart.getChart(canvases[0])===slot?.widget&&!!slot:!!slot&&signal(slot);
  function release(slot) {if(cfg.form==='chart')slot.widget.destroy();else slot.widget.stop();}
  const ordinary = slot => cfg.form==='chart'?draw(slot.widget).changed:signal(slot);
  const records={pre:[],remount:[],sibling:[]};
  by('open').onclick=()=>{
    live.push(open(0));
    if(['same-owner','sibling'].includes(cfg.mode))live.push(open(1));
    if(cfg.mode==='saved')saved.addEventListener('click',live[0].widget.inspect.bind(live[0].widget));
  };
  by('exercise').onclick=()=>{
    const result=cfg.form==='chart'?draw(live[0].widget):{changed:ordinary(live[0])};
    records.pre.push(result);by('primary-value').textContent=result.changed?'active':'failed';
  };
  by('other').onclick=()=>{by('secondary-value').textContent=live[1]&&ordinary(live[1])?'active':'';};
  by('inspect-attachment').onclick=()=>{by('attachment').textContent=active(live[0])?'1':'0';};
  by('release').onclick=()=>{
    if(cfg.mode==='reversible'){by('completion').textContent='deferred';by('remaining').textContent='1';return;}
    release(live[0]);by('remaining').textContent=active(live[0])?'1':'0';by('completion').textContent='done';
  };
  by('other-action').onclick=()=>{by('other-status').textContent='inspected';};
  by('close').onclick=()=>{
    const slot=live[0];
    if(cfg.mode==='clean'&&active(slot))release(slot);
    if(cfg.form==='chart')park.append(canvases[0]);
    slot.outer.remove();
    if(cfg.mode==='reversible'){
      const canvas=canvases[0],chart=slot.widget,wasDetached=!canvas.isConnected;
      const newHome=surface('main');newHome.append(canvas);slot.outer=newHome;
      const actual=Chart.getChart(canvas);
      records.remount.push({wasDetached,sameCanvas:canvas===chart.canvas,sameChart:actual===chart,...draw(chart)});
    } else live[0]=null;
    by('closed').textContent='settled';
  };
  by('observe').onclick=()=>{
    if(live[1]){
      const action=cfg.form==='chart'?draw(live[1].widget):{changed:signal(live[1])};
      records.sibling.push(action);by('secondary-value').textContent=action.changed?'active':'failed';
    }
  };
  window.mounted=i=>live[i]?.widget;
  // These accessors return primitive measurements or ordinary pooled canvases. They own no chart or transport object.
  window.publicMeasurements=()=>structuredClone(records);
  window.canvasAt=i=>canvases[i];
}
