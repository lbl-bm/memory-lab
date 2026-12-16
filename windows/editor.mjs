const { probe, cleanup, steps, gc } = globalThis.settings;
const bus = new EventTarget();
const records = [];
let current = null;
const observer = probe ? (await import('/observer.mjs')).installResourceObserver({
  epochId: crypto.randomUUID(),
  registry: { sites: ['addEventListener', 'removeEventListener'].map(operation => ({ id: operation, operation })) },
}) : null;

function register(operation, instance) {
  if (!observer) return bus[operation]('edit', instance);
  const caller = new Error().stack.split('\n')[2];
  records[instance.id][operation] = caller?.match(/editor\.mjs:\d+:\d+/)?.[0] ?? null;
  observer.prepare(operation, bus, operation)('edit', instance);
}

class Editor {
  edits = 0;
  handleEvent(event) {
    if (event.detail === this.id) this.edits++;
  }
  constructor(id) {
    this.id = id;
    records.push({ id, ref: new WeakRef(this), objectId: observer?.trackObject(this, String(id)), ended: false });
    register('addEventListener', this);
  }
}

const peer = new Editor(0);
const output = document.querySelector('output');
function render() {
  output.textContent = current ? 'Editing ' + current.edits : 'Home';
}
function edit(editor) {
  bus.dispatchEvent(new CustomEvent('edit', { detail: editor.id }));
  return editor.edits;
}
document.querySelector('#open').onclick = () => {
  current = new Editor(records.length);
  render();
};
document.querySelector('#edit').onclick = () => { edit(current); render(); };
document.querySelector('#close').onclick = () => {
  if (cleanup) register('removeEventListener', current);
  records[current.id].ended = true;
  current = null;
  render();
};
render();
globalThis.calibration = {
  steps, gc,
  baseline() {
    const before = peer.edits;
    return { home: output.textContent === 'Home' && current === null,
      peerAdvanced: edit(peer) === before + 1 };
  },
  inspect() {
    const report = observer?.report();
    return {
      epoch: report?.epochId, coverage: report?.coverage,
      instances: records.map(({ id, ref, objectId, ended, addEventListener, removeEventListener }) => {
        const listener = report?.resources.find(r => r.callbackId === objectId);
        return { id, ended, alive: !!ref.deref(), objectId, resource: listener?.id,
          registration: listener?.state, target: listener?.targetId, site: listener?.registrationSiteId,
          registeredAt: addEventListener, removedAt: removeEventListener };
      }),
    };
  },
};
