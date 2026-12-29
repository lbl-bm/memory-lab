import { Columns } from './columns.js';

class Channel {
  constructor() {
    this.members = new Map();
    this.index = new Columns();
    this.updated = new Set();
  }

  nearest(sheet, glyph) {
    const { u } = glyph.position().measure();
    const range = glyph.frame.matrix.paper.step;
    const candidates = this.index.nearby(u, range);
    return candidates.find(({ item }) => {
      const owner = item.frame.view.board;
      return owner !== sheet && this.members.get(owner.id) === owner;
    });
  }

  refresh() {
    const edits = this.updated;
    this.updated = new Set();
    for (const sheet of edits) this.index.replace(sheet);
    for (const sheet of this.members.values()) {
      const hit = sheet.selected && this.nearest(sheet, sheet.selected);
      sheet.indicate(hit);
    }
  }
}

export class Guides {
  constructor() {
    this.channels = new Map();
  }

  connect(sheet) {
    const name = sheet.format;
    let lane = this.channels.get(name);
    if (!lane) this.channels.set(name, lane = new Channel());
    lane.members.set(sheet.id, sheet);
    const queue = () => {
      if (!lane.updated.size) queueMicrotask(() => {
        if (this.channels.get(name) === lane) lane.refresh();
      });
      lane.updated.add(sheet);
    };
    const abort = new AbortController();
    for (const action of ['paint', 'select']) {
      sheet.addEventListener(action, queue, { signal: abort.signal });
    }
    queue();
    return () => {
      abort.abort();
      lane.index.erase(sheet);
      lane.members.delete(sheet.id);
      if (!lane.members.size) this.channels.delete(name);
    };
  }

  snap(sheet, glyph) {
    const hit = this.channels.get(sheet.format).nearest(sheet, glyph);
    if (hit) {
      const { u, v } = glyph.position().measure();
      return glyph.frame.locate({ u: u + hit.dx, v });
    }
  }
}
