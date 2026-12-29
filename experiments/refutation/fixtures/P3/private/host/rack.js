import {Mix} from './edits.js';
import {Strip} from './strip.js';

export class Rack {
  views=new Map();
  constructor(stage,shelf,services){
    this.stage=stage;
    this.shelf=shelf;
    this.services=services;
    this.mount('main',new Mix(services.waves.get('harbour')));
  }
  mount(name,mix){
    const strip=new Strip(name,mix,this.services);
    this.views.set(name,strip);
    this.stage.append(strip.root);
  }
  compare(){
    this.mount('compare',this.views.get('main').mix.fork());
  }
  async save(){
    const {presets,waves,transport}=this.services;
    const strip=this.views.get('compare');
    this.views.delete('compare');
    strip.detach();
    try{
      await presets.store(strip);
      presets.display(this.shelf,mix=>this.apply(mix));
    }finally{
      waves.park(strip.surface);
      transport.seek(0);
    }
  }
  apply(mix){
    this.views.get('main').change(mix);
  }
}
