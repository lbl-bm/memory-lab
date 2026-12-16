import { action as change } from '../../toolbox/sample/scenario.mjs';
export { setup,assertBaseline,subject,back,peer } from '../../toolbox/sample/scenario.mjs';

export async function action(page,n) {
  await change(page,n);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}
