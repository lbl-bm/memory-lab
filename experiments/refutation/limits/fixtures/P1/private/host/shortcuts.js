const moves = new Map([
  ['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]],
  ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]]
]);

export class Shortcuts {
  constructor() {
    this.routes = new Map();
    this.keys = new WeakMap();
    document.addEventListener('keydown', event => this.dispatch(event));
  }

  dispatch(event) {
    const token = this.keys.get(event.target);
    const session = this.routes.get(token);
    if (!session) return;
    const board = session.board;
    const key = event.key;
    if (event.ctrlKey && key.toLowerCase() === 'z') board.run(event.shiftKey ? 'redo' : 'undo');
    else if (key === 'Escape') board.select(null);
    else if (key === 's') board.run('snap');
    else if (moves.has(key)) board.nudge(...moves.get(key));
    else return;
    event.preventDefault();
  }

  attach(board) {
    const token = Symbol(board.id);
    const abort = new AbortController();
    const { canvas, panel } = board.view;
    this.keys.set(canvas, token);
    this.routes.set(token, { board, abort });
    canvas.addEventListener('click', event => {
      const found = Array.from(board.art.values()).reverse().find(
        item => item.movable && item.contains(event.offsetX, event.offsetY)
      );
      board.select(found || null);
    }, { signal: abort.signal });
    panel.addEventListener('click', event => {
      const cmd = event.target.dataset.cmd;
      if (cmd) board.run(cmd);
    }, { signal: abort.signal });
    return () => {
      this.keys.delete(canvas);
      this.routes.delete(token);
      abort.abort();
    };
  }
}
