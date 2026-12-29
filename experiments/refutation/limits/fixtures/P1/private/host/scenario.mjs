import assert from 'node:assert/strict';

const clickBadge = (page, id) => page.locator('#' + id + ' canvas').click({ position: { x: 180, y: 100 } });
const key = (page, name) => page.keyboard.press(name);
const history = (page, id) => page.textContent('#' + id + ' .counter');
const center = page => page.click('#press [data-cmd="center"]');

async function artwork(page, id, delta) {
  const panel = page.locator('#' + id);
  assert.ok(await panel.isVisible());
  const layout = await panel.evaluate((element, shift) => {
    const canvas = element.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const sample = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    return {
      point: element.querySelector('.point').textContent,
      badge: sample(160 + shift, 88),
      lot: sample(37, 141),
      outside: sample(144 + shift, 89)
    };
  }, delta);
  assert.equal(layout.point, (168 + delta) + ' × 88');
  assert.deepEqual(layout.badge, id === 'proof' ? [183, 76, 49, 255] : [0, 106, 99, 255]);
  assert.deepEqual(layout.lot, [96, 115, 124, 255]);
  assert.deepEqual(layout.outside, [255, 253, 244, 255]);
  return layout;
}

export async function setup(page) {
  await page.waitForSelector('#press canvas');
  assert.equal(await history(page, 'press'), '0 / 0');
  assert.ok(await page.isDisabled('#repeat'));
}

export async function action(page, n) {
  await page.click('#open');
  assert.equal(await page.textContent('#proof h3'), '打样 ' + (n + 1));
  assert.equal(await history(page, 'proof'), '0 / 0');
  assert.ok(await page.isDisabled('#open'));
  await artwork(page, 'proof', 0);
  await clickBadge(page, 'proof');
  await key(page, 'ArrowRight');
  await artwork(page, 'proof', 24);
  assert.equal(await page.textContent('#proof .guide'), '限定  -24');
  await key(page, 's');
  await artwork(page, 'proof', 0);
  await key(page, 'Control+z');
  await artwork(page, 'proof', 24);
  await key(page, 'Control+Shift+z');
  await artwork(page, 'proof', 0);
  await key(page, n % 2 ? 'ArrowLeft' : 'ArrowRight');
  const delta = n % 2 ? -24 : 24;
  await artwork(page, 'proof', delta);
  await artwork(page, 'press', 0);
  await page.click('#apply');
  await artwork(page, 'press', delta);
  assert.equal(await page.textContent('#proof .guide'), '限定  0');
  assert.equal(await page.textContent('#saved'), '打样 ' + (n + 1));
}

export async function back(page, n) {
  const delta = n % 2 ? -24 : 24;
  await page.click('#close');
  assert.equal(await page.locator('#proof canvas').count(), 0);
  await artwork(page, 'press', delta);
  await center(page);
  await artwork(page, 'press', 0);
  await page.click('#repeat');
  await artwork(page, 'press', delta);
  await center(page);
  const total = 4 * (n + 1);
  assert.equal(await history(page, 'press'), total + ' / ' + total);
}

export async function assertBaseline(page) {
  assert.ok(await page.isHidden('#proof'));
  assert.ok(await page.isEnabled('#open'));
  assert.ok(await page.isDisabled('#apply'));
  assert.ok(await page.isDisabled('#close'));
  assert.equal(await page.textContent('#press .guide'), '未选中');
  return artwork(page, 'press', 0);
}

export async function peer(page) {
  const count = Number((await history(page, 'press')).split(' / ')[0]);
  assert.ok(count >= 4 && count % 4 === 0);
  await clickBadge(page, 'press');
  assert.equal(await page.textContent('#press .guide'), '无参考');
  const position = i => i % 2 ? (Math.floor(i / 4) % 2 ? -24 : 24) : 0;
  for (let i = count - 1; i >= 0; i--) {
    await key(page, 'Control+z');
    await artwork(page, 'press', position(i));
  }
  assert.ok(await page.isDisabled('#press [data-cmd="undo"]'));
  for (let i = 1; i <= count; i++) {
    await key(page, 'Control+Shift+z');
    await artwork(page, 'press', position(i));
  }
  assert.ok(await page.isDisabled('#press [data-cmd="redo"]'));
  await key(page, 'Escape');
}
