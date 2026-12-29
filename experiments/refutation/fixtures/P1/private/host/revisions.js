export class Revisions {
  live = new Map();
  // Reuse the most recent published values as a baseline for comparing offers.
  latest = new Map();

  join(grid) {
    const lane = {grid, stack: [], version: 0};
    this.live.set(grid.revision, lane);
    return lane;
  }

  apply(lane, changes) {
    const {grid, stack} = lane;
    const inverse = [];
    for (const {sku, units} of changes) {
      const row = grid.rows.get(sku);
      if (row.units === units) continue;
      inverse.push({sku, units: row.units});
      row.units = units;
    }
    if (!inverse.length) return;
    stack.push(inverse);
    this.refresh(lane);
  }

  undo(lane) {
    const inverse = lane.stack.pop();
    if (!inverse) return;
    for (const {sku, units} of inverse) lane.grid.rows.get(sku).units = units;
    this.refresh(lane);
  }

  refresh(lane) {
    lane.version++;
    lane.grid.paint(lane.stack.length > 0);
  }

  compare(book, rows) {
    const previous = this.latest.get(book);
    const changed = rows.filter(row => previous?.get(row.sku) !== row.units);
    this.latest.set(book, new Map(rows.map(row => [row.sku, row.units])));
    return previous ? changed.length : null;
  }

  leave(lane) {
    const revision = lane.grid.revision;
    if (this.live.get(revision) === lane) this.live.delete(revision);
  }
}
