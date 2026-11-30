// Offline public UI with ordinary mounted state. The scorer alone calls mounted().
export function installWorkflow() {
  const cfg = window.settings, $ = q => document.querySelector(q);
  // The mounted toolbar reuses its permanent DOM controls for normal actions.
  const savedControl = $('#saved'), sideControl = $('#side-events');
  const live = [];
  const visible = () => document.querySelectorAll('#main .surface').length;
  class Viewer { update() { $('#display').textContent = 'active'; } }
  function readSaved() {
    if (typeof this.getActive === 'function') this.getActive();
    else this.getValue(true);
    $('#saved-state').textContent = 'available';
  }
  function make(slot, extraScope = false, hidden = false) {
    const outer = document.createElement('div');
    outer.className = 'surface';
    if (!hidden) $(extraScope ? '#side' : '#main').append(outer);
    if (cfg.family === 'map') {
      outer.style.cssText = 'height:96px;width:160px';
      const widget = new ol.interaction.MouseWheelZoom();
      const map = new ol.Map({target:outer,controls:[],interactions:[widget],layers:[],
        view:new ol.View({center:[0,0],zoom:2})});
      map.renderSync();
      return {outer,widget,map};
    }
    if (cfg.family === 'select') {
      const host = outer.appendChild(document.createElement('div'));
      const vue = new Vue({el:host,data:{visible:true},render(h){
        return h('div',this.visible?[h('select',{ref:'select'},['one','two'].map(v=>h('option',{attrs:{value:v}},v)))]:[]);
      }});
      const widget = new Choices(vue.$refs.select,{searchEnabled:true});
      return {outer,widget,vue};
    }
    const widget = new Viewer(), controller = new AbortController();
    const owner = extraScope ? sideControl : document;
    owner.addEventListener('input',widget.update.bind(widget),{signal:controller.signal});
    return {outer,widget,controller,owner};
  }
  function use(entry) {
    if (!entry) return '';
    if (entry.map) {
      entry.map.getView().setZoom(3);entry.map.renderSync();
      return String(entry.map.getView().getZoom());
    }
    if (entry.vue) {
      entry.widget.setValueByChoice('two');return String(entry.widget.getValue(true));
    }
    $('#display').textContent = '';
    entry.owner.dispatchEvent(new Event('input'));
    return $('#display').textContent;
  }
  function attached(entry) {
    if (entry.map) return Number(entry.map.getInteractions().getArray().includes(entry.widget));
    if (entry.vue) return Number(!!entry.outer.querySelector('.choices'));
    return Number(!entry.controller.signal.aborted);
  }
  function detach(entry) {
    if (entry.map) entry.map.removeInteraction(entry.widget);
    else if (entry.vue) entry.widget.destroy();
    else entry.controller.abort();
  }
  $('#open').onclick = () => {
    live.push(make(0));
    if (cfg.second || cfg.side || cfg.ambiguous) live.push(make(1,cfg.side,cfg.ambiguous));
    if (cfg.saved) savedControl.addEventListener('click',readSaved.bind(live[0].widget));
  };
  $('#exercise').onclick = () => { $('#primary-value').textContent = use(live[0]); };
  $('#other').onclick = () => { $('#secondary-value').textContent = use(live[1]); };
  $('#inspect-attachment').onclick = () => { $('#attachment').textContent=live[0]?String(attached(live[0])):'unmounted'; };
  $('#release').onclick = async () => {
    $('#completion').textContent='pending';
    if (cfg.deferred) await new Promise(resolve=>$('#confirm').addEventListener('click',resolve,{once:true}));
    if (!live[0]) return;
    detach(live[0]);
    $('#remaining').textContent=String(attached(live[0]));
    $('#completion').textContent='done';
  };
  $('#other-action').onclick = () => { $('#other-status').textContent='inspected'; };
  $('#close').onclick = async () => {
    const entry=live[0];
    if (!cfg.mounted) {
      if (cfg.clean && attached(entry)) detach(entry);
      if (entry.map) entry.map.setTarget(undefined);
      if (entry.vue) {entry.vue.visible=false;await entry.vue.$nextTick();}
      entry.outer.remove();live[0]=null;
    }
    $('#closed').textContent='settled';
  };
  $('#observe').onclick = () => {
    $('#panel-count').textContent=String(visible());
    $('#secondary-value').textContent=use(live[1]);
  };
  // An oracle may inspect these objects only while the public workflow holds them.
  window.mounted = i => live[i]?.widget;
}
