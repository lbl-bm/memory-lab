import { Axis } from './geometry.js';

class Glyph {
  constructor(frame, style) {
    this.frame = frame;
    Object.assign(this, style);
    this.place(frame.locate(style.origin));
  }

  position() {
    return this.frame.at(this.x, this.y);
  }

  place(pos) {
    const { width, height } = this.frame.matrix;
    this.x = Math.max(this.w / 2, Math.min(pos.x, width - this.w / 2));
    this.y = Math.max(this.h / 2, Math.min(pos.y, height - this.h / 2));
  }

  contains(x, y) {
    return Math.abs(x - this.x) < this.w / 2 && Math.abs(y - this.y) < this.h / 2;
  }

  draw(ctx, selected) {
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x - this.w / 2, this.y - this.h / 2, this.w, this.h);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(this.text, this.x, this.y + 5);
    if (selected) {
      ctx.strokeStyle = '#b03515';
      ctx.lineWidth = 2;
      ctx.strokeRect(this.x - this.w / 2 - 4, this.y - this.h / 2 - 4, this.w + 8, this.h + 8);
    }
  }
}

export class Paper {
  constructor(board, panel, matrix) {
    this.board = board;
    this.panel = panel;
    this.canvas = document.createElement('canvas');
    this.canvas.tabIndex = 0;
    this.canvas.width = matrix.width;
    this.canvas.height = matrix.height;
    this.canvas.setAttribute('aria-label', board.title);
    panel.querySelector('h3').textContent = board.title;
    panel.querySelector('.area').append(this.canvas);
    this.axis = new Axis(this, matrix);
    this.ctx = this.canvas.getContext('2d');
  }

  shape(style) {
    return new Glyph(this.axis, style);
  }

  paint(book) {
    const { width, height, scale, paper, inset } = this.axis.matrix;
    const c = this.ctx;
    c.fillStyle = '#fffdf4';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#eee9db';
    for (let x = inset; x < width; x += paper.step * scale) c.fillRect(x, 0, 1, height);
    c.fillStyle = '#223b43';
    c.font = '15px sans-serif';
    c.textAlign = 'left';
    c.fillText('PORTSIDE     ·     24 枚装', 20, 32);
    for (const glyph of this.board.art.values()) {
      glyph.draw(c, glyph === this.board.selected);
    }
    const target = this.board.art.get('badge');
    const pos = target.position().measure();
    this.panel.querySelector('.point').textContent = pos.u + ' × ' + pos.v;
    const counter = this.panel.querySelector('.counter');
    counter.textContent = book.past.length + ' / ' + (book.past.length + book.future.length);
    this.panel.querySelector('[data-cmd="undo"]').disabled = !book.past.length;
    this.panel.querySelector('[data-cmd="redo"]').disabled = !book.future.length;
    const marker = this.panel.querySelector('.cursor');
    marker.hidden = !this.board.selected;
    if (!marker.hidden) {
      const p = this.axis.display(this.board.selected.position());
      marker.style.left = p.x + 'px';
      marker.style.top = (p.y + 36) + 'px';
    }
  }

  hint(hit) {
    const text = hit ? hit.item.text + '  ' + hit.dx : '无参考';
    this.panel.querySelector('.guide').textContent = this.board.selected ? text : '未选中';
  }

  remove() {
    this.canvas.remove();
    this.panel.querySelector('.cursor').hidden = true;
  }
}
