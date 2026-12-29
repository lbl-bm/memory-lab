// Each format has its own vertical snap lines. Lists also serve the guide readout.
export class Columns {
  constructor() {
    this.lines = new Map();
  }

  replace(sheet) {
    this.erase(sheet);
    for (const glyph of sheet.art.values()) {
      if (glyph === sheet.selected) continue;
      const x = glyph.position().measure().u;
      let matches = this.lines.get(x);
      if (!matches) this.lines.set(x, matches = new Set());
      matches.add(glyph);
    }
  }

  erase(sheet) {
    for (const [x, matches] of this.lines) {
      for (const glyph of matches) {
        if (glyph.frame.view.board === sheet) matches.delete(glyph);
      }
      if (!matches.size) this.lines.delete(x);
    }
  }

  nearby(origin, distance) {
    const hits = [];
    for (const [x, matches] of this.lines) {
      const dx = x - origin;
      if (Math.abs(dx) > distance) continue;
      for (const item of matches) hits.push({ item, dx });
    }
    return hits.sort((a, b) => Math.abs(a.dx) - Math.abs(b.dx));
  }
}
