import { Artboard } from './artboard.js';
import { Timeline } from './timeline.js';
import { Guides } from './guides.js';
import { Shortcuts } from './shortcuts.js';
import { Formats } from './geometry.js';
import { Plates } from './plates.js';

export class PrintShop {
  constructor() {
    this.desks = new Map();
    this.timeline = new Timeline();
    this.guides = new Guides();
    this.shortcuts = new Shortcuts();
    this.formats = new Formats();
    this.plates = new Plates(this.timeline);
  }

  open(options) {
    if (this.desks.has(options.id)) throw new Error('Already open');
    const sheet = new Artboard(this, options);
    this.desks.set(options.id, sheet);
    sheet.indicate(null);
  }

  send(origin, destination) {
    const source = this.desks.get(origin);
    const target = this.desks.get(destination);
    this.plates.imprint(source, target);
    return this.plates.samples.get(source.format).label;
  }

  repeat(id) {
    this.plates.print(this.desks.get(id));
  }

  dismiss(id) {
    const sheet = this.desks.get(id);
    this.desks.delete(id);
    sheet.close();
  }
}
