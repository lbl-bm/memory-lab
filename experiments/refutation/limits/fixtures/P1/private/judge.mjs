import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export { peer, assertBaseline } from '../public/scenario.mjs';

export async function setup(page) {
  await ui.setup(page);
  await page.evaluate(() => {
    const current = globalThis.lab.services().get('desks').get('press');
    globalThis.__printReview = { peer: new WeakRef(current), seen: new WeakSet([current]) };
  });
}

export function subject(role) {
  const desks = globalThis.lab.services().get('desks');
  const review = globalThis.__printReview;
  const opened = role === 'opened';
  if (desks.size !== (opened ? 2 : 1) || desks.has('proof') !== opened) throw Error('desk count');
  const press = desks.get('press');
  if (review.peer.deref() !== press) throw Error('production editor replaced');
  for (const [id, board] of desks) {
    const canvas = document.querySelector('#' + id + ' canvas');
    if (board.id !== id || board.constructor !== press.constructor ||
        !canvas?.isConnected || board.view.canvas !== canvas || board.view.board !== board ||
        board.art.size !== 2 || board.art.get('badge').y !== 100 ||
        board.art.get('badge').x !== press.art.get('badge').x) throw Error('wrong print layout');
  }
  if (!opened) return press;
  const proof = desks.get('proof');
  if (proof === press || proof.art === press.art || !proof.selected ||
      proof.selected !== proof.art.get('badge')) throw Error('missing edited proof');
  return proof;
}

export async function action(page, n) {
  await ui.action(page, n);
  const handle = await page.evaluateHandle(subject, 'opened');
  try {
    await page.evaluate((board) => {
      const review = globalThis.__printReview;
      if (review.seen.has(board)) throw Error('reused editor');
      review.seen.add(board);
      review.active = new WeakRef(board);
      review.canvas = new WeakRef(board.view.canvas);
    }, handle);
  } finally { await handle.dispose(); }
}

export async function back(page, n) {
  await ui.back(page, n);
  assert.ok(await page.evaluate(() => {
    const review = globalThis.__printReview;
    const board = review.active.deref();
    const live = globalThis.lab.services().get('desks');
    return !review.canvas.deref()?.isConnected && (!board || !Array.from(live.values()).includes(board));
  }));
  const handle = await page.evaluateHandle(subject, 'peer');
  await handle.dispose();
}
