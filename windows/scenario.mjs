import assert from 'node:assert/strict';

export async function setup(page) {
  await page.waitForFunction(() => !!globalThis.calibration);
}
export async function action(page) {
  const steps = await page.evaluate(() => calibration.steps);
  let edits = 0;
  for (const step of steps.slice(0, -1)) {
    await page.click('#' + step);
    if (step === 'edit') edits++;
    assert.equal(await page.textContent('output'), 'Editing ' + edits);
  }
  return { edits };
}
export async function back(page) {
  await page.click('#close');
}
export async function assertBaseline(page) {
  const state = await page.evaluate(() => calibration.baseline());
  assert.deepEqual(state, { home: true, peerAdvanced: true });
  return state;
}
// runner.collectSample already performs two collections at each checkpoint.
export async function observe(page, cdp) {
  const gc = await page.evaluate(() => calibration.gc);
  for (let i = 2; i < gc; i++) await cdp.send('HeapProfiler.collectGarbage');
}
export async function followup(page) {
  return page.evaluate(() => calibration.inspect());
}
