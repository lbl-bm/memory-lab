class Revision {
  constructor(title) {
    this.title = title;
    this.changes = new Map();
  }

  add(item, next) {
    const last = this.changes.get(item.id);
    const start = last ? last.start : item.position();
    if (start.x === next.x && start.y === next.y) this.changes.delete(item.id);
    else this.changes.set(item.id, { start, end: next });
  }

  apply(board, forward) {
    for (const [id, change] of this.changes) {
      board.art.get(id).place(forward ? change.end : change.start);
    }
    board.commit(this.title);
  }
}

class Book {
  constructor() {
    this.past = [];
    this.future = [];
  }

  append(board, row) {
    if (!row.changes.size) return;
    this.future.length = 0;
    this.past.push(row);
    row.apply(board, true);
  }

  play(board, forward) {
    const from = forward ? this.future : this.past;
    const to = forward ? this.past : this.future;
    if (!from.length) return;
    const row = from.pop();
    to.push(row);
    row.apply(board, forward);
  }
}

export class Timeline {
  constructor() {
    this.books = new Map();
  }

  bind(board) {
    const book = new Book();
    this.books.set(board.id, book);
    return () => this.books.delete(board.id);
  }

  record(board, title, positions) {
    const row = new Revision(title);
    for (const [id, target] of positions) {
      const layer = board.art.get(id);
      if (layer) row.add(layer, layer.frame.project(target));
    }
    this.books.get(board.id).append(board, row);
  }

  step(board, forward) {
    this.books.get(board.id).play(board, forward);
  }
}
