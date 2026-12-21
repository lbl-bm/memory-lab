import assert from 'node:assert/strict';

export async function setup(page) {
  await page.locator('#add').waitFor();
  assert.equal(await page.locator('#regular').inputValue(), '2027-05-10');
}

export async function assertBaseline(page) {
  assert(await page.locator('#add').isEnabled());
  assert.equal(await page.locator('#draft > *').count(), 0);
  assert(await page.locator('#regular').isVisible());
  assert.match(await page.locator('#regular').inputValue(), /^2027-05-1[01]$/);
  assert.equal(await page.locator('[aria-label="May 18, 2027"]:visible').count(), 0);
  return { temporary: false, regular: true };
}

export async function action(page) {
  await page.locator('#add').click();
  assert(await page.locator('#add').isDisabled());
  const field = page.locator('#extra');
  assert.equal(await field.inputValue(), '2027-05-14');
  await field.click();
  await page.locator('[aria-label="May 18, 2027"]:visible').click();
  assert.equal(await field.inputValue(), '2027-05-18');
}

export async function back(page) {
  const regular = await page.locator('#regular').inputValue();
  await page.locator('#cancel').click();
  assert.equal(await page.locator('#extra').count(), 0);
  assert.equal(await page.locator('#regular').inputValue(), regular);
}

export async function peer(page) {
  const field = page.locator('#regular');
  const day = (await field.inputValue()) === '2027-05-10' ? '11' : '10';
  await field.click();
  await page.locator(`[aria-label="May ${day}, 2027"]:visible`).click();
  assert.equal(await field.inputValue(), '2027-05-' + day);
}
