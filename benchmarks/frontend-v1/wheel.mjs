import { action as change } from '../../toolbox/sample/scenario.mjs';
export { setup,assertBaseline,subject,back,peer } from '../../toolbox/sample/scenario.mjs';

export async function action(page,n) {
  await change(page,n);
  await page.locator('#draft .ol-viewport').hover();
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(()=>globalThis.demo.subject('opened').getView().getZoom()===4);
}
