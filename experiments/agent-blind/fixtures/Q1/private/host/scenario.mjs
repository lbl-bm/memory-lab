import assert from 'node:assert/strict';

const panel = (page, id) => page.locator('section').filter({has: page.locator('#' + id)});
const sample = view => view.locator('canvas').evaluate(el => {
  const x = Math.round(el.width / 14), y = Math.round(el.height / 8);
  return [...el.getContext('2d').getImageData(x, y, 1, 1).data];
});

export async function setup(page) {
  await page.locator('#open').waitFor();
  const home = panel(page, 'overview');
  assert.equal(await home.locator('output').textContent(), '请选择时段');
  assert.equal((await sample(home))[3], 255);
}

export async function assertBaseline(page) {
  const home = panel(page, 'overview');
  assert.equal(await page.locator('section').count(), 1);
  assert.equal(await page.locator('#compare').count(), 0);
  assert(await page.locator('#open').isVisible());
  assert(await page.locator('#close').isHidden());
  assert(await home.locator('canvas').isVisible());
  assert.equal(await home.locator('h2').textContent(), '概览 · 本周');
  assert.equal(await home.locator('output').textContent(), '请选择时段');
  return {panels: 1, week: '本周', firstCell: await sample(home)};
}

export async function action(page) {
  await page.locator('#open').click();
  const view = panel(page, 'compare');
  assert.equal(await page.locator('section').count(), 2);
  assert.equal(await view.locator('h2').textContent(), '对照 · 上周');
  assert.equal(await view.locator('output').textContent(), '请选择时段');
  const lastWeek = await sample(view);
  await view.locator('button').click();
  assert.equal(await view.locator('h2').textContent(), '对照 · 本周');
  assert.notDeepEqual(await sample(view), lastWeek);
  assert.deepEqual(await sample(view), await sample(panel(page, 'overview')));
  await view.locator('canvas').click({position:{x: 270, y: 154}});
  assert.equal(await view.locator('output').textContent(), '周五晚间 · 95 人');
  assert.equal(await panel(page, 'overview').locator('output').textContent(), '请选择时段');
}

export async function back(page) {
  await page.locator('#close').click();
  assert.equal(await page.locator('#compare').count(), 0);
  assert.equal(await page.locator('canvas').count(), 1);
}

export async function peer(page) {
  const home = panel(page, 'overview');
  const current = await sample(home);
  await home.locator('button').click();
  assert.equal(await home.locator('h2').textContent(), '概览 · 上周');
  assert.notDeepEqual(await sample(home), current);
  await home.locator('canvas').click({position:{x: 90, y: 66}});
  assert.equal(await home.locator('output').textContent(), '周二午间 · 69 人');
  await home.locator('button').click();
  assert.deepEqual(await sample(home), current);
}
