export class Grid {
  constructor(book, revision, rows, panel, edit) {
    this.book = book;
    this.revision = revision;
    this.rows = new Map(rows.map(row => [row.sku, {...row}]));
    this.root = document.createElement('article');
    this.root.innerHTML = '<table><thead><tr><th>货号</th><th>单价</th><th>件数</th><th>金额</th></tr></thead><tbody></tbody></table><footer><button class="undo">撤销</button> <output></output></footer>';
    const body = this.root.querySelector('tbody');
    for (const {sku, cents} of rows) {
      const tr = body.insertRow();
      tr.dataset.sku = sku;
      tr.insertCell().textContent = sku;
      tr.insertCell().textContent = (cents / 100).toFixed(2);
      const input = document.createElement('input');
      input.type = 'number';
      input.min = 1;
      input.max = 100;
      input.onchange = () => {
        if (input.checkValidity() && input.value) edit(sku, input.valueAsNumber);
        else this.paint();
      };
      tr.insertCell().append(input);
      tr.insertCell();
    }
    this.root.querySelector('.undo').onclick = () => edit(null);
    panel.append(this.root);
    this.paint();
  }

  paint(canUndo) {
    for (const tr of this.root.querySelectorAll('tbody tr')) {
      const {units, cents} = this.rows.get(tr.dataset.sku);
      tr.querySelector('input').value = units;
      tr.cells[3].textContent = (units * cents / 100).toFixed(2);
    }
    if (canUndo !== undefined) this.root.querySelector('.undo').disabled = !canUndo;
  }

  report(text) {
    this.root.querySelector('output').textContent = text;
  }

  copy() {
    return Array.from(this.rows.values(), row => ({...row}));
  }

  detach() {
    this.root.remove();
  }
}
