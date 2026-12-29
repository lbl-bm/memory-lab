import {estimate} from './pricing.js';

export class Calculations {
  pending = new Map();
  results = new Map();
  terms = new Map();

  configure(book, terms) {
    this.terms.set(book, terms);
  }

  request(lane, currency) {
    const {grid, version} = lane;
    const id = grid.revision;
    let batch = this.pending.get(id);
    if (!batch) {
      batch = {lane, version, currency};
      this.pending.set(id, batch);
      batch.ready = new Promise(resolve => requestAnimationFrame(() => {
        resolve(this.flush(id, batch));
      }));
    }
    batch.version = version;
    batch.currency = currency;
    return batch.ready;
  }

  flush(id, batch) {
    if (this.pending.get(id) !== batch) return;
    this.pending.delete(id);
    const {lane, version, currency} = batch;
    if (lane.version !== version) return;
    const {grid} = lane;
    let result = this.results.get(id);
    if (!result || result.version !== version) {
      const invoice = estimate(grid, this.terms.get(grid.book));
      result = {version, invoice};
      this.results.set(id, result);
    }
    result.invoice.present(currency);
    return result.invoice.offer;
  }

  async checkout(lane) {
    const id = lane.grid.revision;
    const active = this.pending.get(id);
    const offer = active ? await active.ready : this.results.get(id).invoice.offer;
    this.results.delete(id);
    return offer;
  }
}
