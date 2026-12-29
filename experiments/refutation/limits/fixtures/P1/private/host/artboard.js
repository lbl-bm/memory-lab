import { Paper } from './paper.js';

export class Artboard extends EventTarget {
  constructor(shop, options) {
    super();
    const { id, title, format, panel, zoom, margin, shapes } = options;
    this.shop = shop;
    this.id = id;
    this.format = format;
    this.title = title;
    this.selected = null;
    const matrix = shop.formats.resolve(format, zoom, margin);
    this.view = new Paper(this, panel, matrix);
    this.art = new Map(shapes.map(style => [style.id, this.view.shape(style)]));
    this.detach = [
      shop.timeline.bind(this), shop.guides.connect(this), shop.shortcuts.attach(this)
    ];
    this.commit('初始排版');
  }

  commit(title) {
    this.view.paint(this.shop.timeline.books.get(this.id));
    this.dispatchEvent(new CustomEvent('paint', { detail: title }));
  }

  select(item) {
    if (item === this.selected) return;
    this.selected = item;
    this.view.paint(this.shop.timeline.books.get(this.id));
    this.dispatchEvent(new Event('select'));
  }

  indicate(hit) {
    this.view.hint(hit);
  }

  nudge(horizontal, vertical) {
    if (!this.selected) return;
    const point = this.selected.position();
    const { scale, paper } = point.axis.matrix;
    const step = paper.step * scale;
    const newPoint = point.offset(step * horizontal, step * vertical);
    this.shop.timeline.record(this, '平移', [[this.selected.id, newPoint]]);
  }

  run(cmd) {
    const { timeline, guides } = this.shop;
    switch (cmd) {
      case 'undo':
      case 'redo':
        timeline.step(this, cmd === 'redo');
        break;
      case 'center': {
        const positions = [];
        for (const item of this.art.values()) {
          if (item.movable) positions.push([item.id, item.frame.locate(item.origin)]);
        }
        timeline.record(this, '复位', positions);
        break;
      }
      case 'snap': {
        if (!this.selected) return;
        const point = guides.snap(this, this.selected);
        if (point) timeline.record(this, '对齐', [[this.selected.id, point]]);
        break;
      }
    }
  }

  close() {
    this.select(null);
    for (const release of this.detach.reverse()) release();
    this.detach.length = 0;
    this.view.remove();
  }
}
