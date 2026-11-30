// Executed in a fresh, offline browser context. The mounted object is exposed
// only during the operation so its CDP identity can be read before teardown.
export function installWorkload(mode) {
  const app = globalThis.qualityWorkspace = { entries: mode === 'dictionary' ? {} : [], history: [] };
  class Model {}
  class Envelope { constructor(content) { this.content = content; } }
  class PageRecord { constructor(model) { this.value = model; } }
  class Background {}
  let current = null;
  let sequence = 0;
  if (mode.startsWith('choices-')) {
    const host = document.createElement('div');
    document.body.append(host);
    app.view = new Vue({ el: host, data: { visible: false }, render(h) {
      return h('div', this.visible ? [h('select', { ref: 'field' }, [h('option', 'one'), h('option', 'two')])] : []);
    } });
  }
  globalThis.qualityMount = async () => {
    sequence++;
    if (mode.startsWith('ol-')) {
      const surface = document.createElement('div');
      surface.style.cssText = 'width:200px;height:160px';
      document.body.append(surface);
      const interaction = new ol.interaction.MouseWheelZoom();
      const map = new ol.Map({ target: surface, controls: [], interactions: [interaction], layers: [],
        view: new ol.View({ center: [0, 0], zoom: 2 }) });
      map.renderSync();
      current = { label: interaction, map, surface };
    } else if (mode.startsWith('choices-')) {
      app.view.visible = true;
      await app.view.$nextTick();
      current = { label: new Choices(app.view.$refs.field, { searchEnabled: true }) };
    } else {
      current = { label: new Model() };
    }
  };
  globalThis.qualityMounted = () => current.label;
  globalThis.qualityClose = async () => {
    if (mode.startsWith('ol-')) {
      current.map.setTarget(undefined);
      current.surface.remove();
    } else if (mode.startsWith('choices-')) {
      if (mode === 'choices-destroy') current.label.destroy();
      app.view.visible = false;
      await app.view.$nextTick();
    } else if (mode === 'dictionary') {
      app.entries['item-' + sequence] = new PageRecord(current.label);
    } else {
      const wrapped = ['box', 'box-bounded', 'box-filling'].includes(mode);
      const item = wrapped ? new Envelope(current.label) : mode === 'tuple' ? [current.label] : current.label;
      const capacity = ['bounded', 'box-bounded'].includes(mode) ? 2 : ['filling', 'box-filling'].includes(mode) ? 10 : Infinity;
      if (app.entries.length === capacity) app.entries.shift();
      app.entries.push(item);
      if (mode === 'later') app.history.push(new Background());
    }
    current = null;
  };
  globalThis.qualityFollowup = () => { if (mode === 'deferred') app.entries.length = 0; };
}
