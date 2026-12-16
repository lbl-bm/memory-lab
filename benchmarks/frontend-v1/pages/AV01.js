import plyr from 'upstream/js/plyr.js';
import {mount} from '../../../toolbox/sample/ui.mjs';

mount(host=>{
  const media=host.appendChild(document.createElement('audio'));
  media.preload='none';
  const [player]=plyr.setup(media,{loadSprite:false,iconUrl:'',storage:{enabled:false},controls:['mute','volume']});
  return {
    subject:()=>media,
    change(){
      const initial=media.muted;
      player.toggleMute(!initial);
      return media.muted!==initial && media.isConnected && !!host.querySelector('.plyr');
    },
    close(){
      player.destroy();
      return !media.isConnected && !!host.querySelector('audio') && !host.querySelector('.plyr');
    }
  };
});
