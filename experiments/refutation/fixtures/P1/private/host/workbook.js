import {Grid} from './grid.js';
import {Revisions} from './revisions.js';
import {Calculations} from './calculations.js';
import {Comparison} from './comparison.js';

export class Workbook {
  views = new Map();
  revisions = new Revisions();
  pricing = new Calculations();
  publishing = new Map();
  sequence = 0;
  currency = 'CNY';

  constructor(book, panels, catalog, terms) {
    this.book = book;
    this.panels = panels;
    this.comparison = new Comparison(panels.archive, (book, rows) => {
      const main = this.views.get('main');
      if (main.book === book) this.change(main, rows);
    });
    this.pricing.configure(book, terms);
    this.attach('main', catalog);
  }

  attach(slot, rows) {
    const grid = new Grid(this.book, this.sequence, rows, this.panels[slot], (sku, units) => {
      this.change(grid, sku ? [{sku, units}] : null);
    });
    this.views.set(slot, grid);
    const lane = this.revisions.join(grid);
    grid.paint(false);
    this.pricing.request(lane, this.currency);
    return grid;
  }

  change(grid, changes) {
    const lane = this.revisions.live.get(grid.revision);
    if (changes) this.revisions.apply(lane, changes);
    else this.revisions.undo(lane);
    this.pricing.request(lane, this.currency);
  }

  open() {
    this.sequence++;
    return this.attach('draft', this.views.get('main').copy()).revision;
  }

  convert(currency) {
    this.currency = currency;
    for (const lane of this.revisions.live.values()) this.pricing.request(lane, currency);
    this.comparison.update(currency);
  }

  async publish() {
    const draft = this.views.get('draft');
    const lane = this.revisions.live.get(draft.revision);
    const ready = this.pricing.checkout(lane);
    this.publishing.set(draft.revision, ready);
    this.views.delete('draft');
    this.revisions.leave(lane);
    draft.detach();
    try {
      const offer = await ready;
      const changed = this.revisions.compare(offer.book, offer.rows);
      this.comparison.add(offer, changed, this.currency);
    } finally {
      this.publishing.delete(draft.revision);
    }
  }
}
