import {mount} from './ui.mjs';

// A small dashboard control. Keep the shared service alive with its peer.
const panels=new Map();
let generation=0;
export function start(release) {
  class Panel {
    constructor(host) {
      this.id=++generation;
      this.value=0;
      this.output=host.appendChild(document.createElement('output'));
      panels.set(this.id,this);
    }
    change() {
      this.output.textContent=String(++this.value);
      return Number(this.output.textContent)===this.value && panels.has(this.id);
    }
    close() {
      this.output.remove();
      if (release) panels.delete(this.id);
      return !this.output.isConnected;
    }
    subject() { return this; }
  }
  mount(host=>new Panel(host));
}
