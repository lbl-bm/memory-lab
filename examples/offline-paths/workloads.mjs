// Browser-only workload. The ledger contains counts indexed by integers, never callback or receiver references.
export function installWorkload({form, mode}) {
  const bus = form === 'vue-port' ? new globalThis.Vue() : null;
  const workspace = bus ? {bus} : {slots:[]};
  globalThis.qualityWorkspace = workspace;
  const responses = [];
  let mounted = [], sequence = 0, nextMessage;
  class View {
    constructor() { this.key = ++sequence; responses[this.key] = 0; }
    update() { responses[this.key]++; }
    lexical() { return () => this.update(); }
  }
  let port;
  if (bus) {
    port = new MessageChannel();
    port.port1.onmessage = () => { bus.$emit('pulse'); nextMessage(); nextMessage = null; };
  }
  function pulse() {
    if (bus) return new Promise(done => { nextMessage = done; port.port2.postMessage(1); });
    return new Promise(done => requestAnimationFrame(() => { for (const cb of workspace.slots) cb(); done(); }));
  }
  const remove = cb => {
    if (bus) bus.$off('pulse', cb);
    else { const i = workspace.slots.indexOf(cb); if (i >= 0) workspace.slots.splice(i, 1); }
  };
  globalThis.qualityMount = async () => {
    for (let i=0; i<(mode==='selective'?2:1); i++) {
      const view = new View();
      const cb = mode==='lexical' ? view.lexical() : view.update.bind(view);
      if (bus) bus.$on('pulse', cb); else workspace.slots.push(cb);
      mounted.push({view, cb});
    }
    await pulse();
  };
  globalThis.qualityMounted = i => mounted[i].view;
  globalThis.qualityClose = async () => {
    if (mode==='remove' || mode==='selective') remove(mounted[0].cb);
    if (mode==='evict' || mode==='warm') {
      const list = bus ? bus._events.pulse : workspace.slots;
      const capacity = mode==='evict' ? 2 : 10;
      while (list.length > capacity) remove(list[0]);
    }
    mounted = [];
    const before = responses.slice();
    await pulse();
    return responses.slice(1).map((n,i)=>n-before[i+1]);
  };
  globalThis.qualityFollowup = async () => {
    const before = responses.slice();
    await pulse();
    return responses.slice(1).map((n,i)=>n-before[i+1]);
  };
}
