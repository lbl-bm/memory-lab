// Preserve the physical positions for the next print run.
export class Plates {
  constructor(timeline) {
    this.timeline = timeline;
    this.samples = new Map();
  }

  imprint(source, destination) {
    const layout = new Map();
    const sample = { label: source.title, positions: new Map() };
    for (const [id, mark] of source.art) {
      if (!mark.movable) continue;
      const spot = mark.position();
      layout.set(id, spot);
      sample.positions.set(id, spot.measure());
    }
    this.samples.set(source.format, sample);
    this.timeline.record(destination, source.title, layout);
  }

  print(destination) {
    const sample = this.samples.get(destination.format);
    if (!sample) return;
    const layout = new Map();
    for (const [id, physical] of sample.positions) {
      const mark = destination.art.get(id);
      if (mark) layout.set(id, mark.frame.locate(physical));
    }
    this.timeline.record(destination, sample.label, layout);
  }
}
