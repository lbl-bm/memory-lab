export class Comparison {
  quotes = new Map();
  constructor(container, apply) {
    this.container = container;
    this.apply = apply;
    container.onclick = event => {
      const button = event.target.closest('button[data-revision]');
      if (!button) return;
      const quote = this.quotes.get(Number(button.dataset.revision));
      this.apply(quote.book, quote.rows);
    };
  }

  add(offer, changed, currency) {
    const tr = this.container.insertRow(0);
    const {revision} = offer;
    tr.dataset.revision = revision;
    tr.insertCell().textContent = '报价 ' + revision;
    tr.insertCell().textContent = offer.rows.map(row => row.units).join(' / ');
    tr.insertCell().textContent = changed == null ? '首次' : '变更 ' + changed + ' 项';
    tr.insertCell().textContent = offer.render(currency);
    const button = document.createElement('button');
    button.textContent = '套用数量';
    button.dataset.revision = revision;
    tr.insertCell().append(button);
    this.quotes.set(revision, offer);
  }

  update(currency) {
    for (const tr of this.container.rows) {
      const quote = this.quotes.get(Number(tr.dataset.revision));
      tr.cells[3].textContent = quote.render(currency);
    }
  }
}
