// The shop uses a physical grid. A proof can be drawn at a different scale.
export class Formats {
  constructor() {
    this.paper = new Map();
    this.matrices = new Map();
  }

  register(name, width, height, step) {
    this.paper.set(name, Object.freeze({ name, width, height, step }));
  }

  resolve(name, zoom, margin) {
    const paper = this.paper.get(name);
    const key = [paper.name, zoom, margin].join('/');
    if (!this.matrices.has(key)) {
      this.matrices.set(key, Object.freeze({
        key, paper, scale: zoom, inset: zoom * margin,
        width: zoom * paper.width, height: zoom * paper.height
      }));
    }
    return this.matrices.get(key);
  }
}

export class Position {
  constructor(axis, x, y) {
    this.axis = axis;
    this.x = x;
    this.y = y;
  }

  offset(dx, dy) {
    return this.axis.at(this.x + dx, this.y + dy);
  }

  measure() {
    const { scale, inset } = this.axis.matrix;
    return { u: (this.x - inset) / scale, v: (this.y - inset) / scale };
  }
}

export class Axis {
  constructor(view, matrix) {
    this.view = view;
    this.matrix = matrix;
  }

  at(x, y) {
    return new Position(this, Math.round(x), Math.round(y));
  }

  locate({ u, v }) {
    const { inset, scale } = this.matrix;
    return this.at(inset + u * scale, inset + v * scale);
  }

  project(input) {
    if (input.axis.matrix === this.matrix) return input;
    return this.locate(input.measure());
  }

  display(point) {
    const range = this.view.canvas.getBoundingClientRect();
    const pos = this.project(point);
    return {
      x: range.left + range.width * pos.x / this.matrix.width,
      y: range.top + range.height * pos.y / this.matrix.height
    };
  }
}
