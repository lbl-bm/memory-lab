import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const services=globalThis.lab.services();
  const board=services.get('board'),copy=services.get('copy');
  const text=role==='opened'?copy.body:copy.title;
  const label=text.getParent();
  if(label.getClassName()!=='Label'||label.getStage()!==board||
    label.getText()!==text||label.getTag().width()!==text.width())throw Error('inactive label');
  return label;
}
export async function back(page,n){
  await ui.back(page,n);
  const state=await page.evaluate(()=>{
    const services=globalThis.lab.services();
    const board=services.get('board'),copy=services.get('copy');
    const labels=board.find('Label');
    return [labels.length,labels[0]===copy.title.getParent(),copy.body.getStage()===board,
      copy.body.getParent().getClassName(),copy.body.text(),copy.body.fontSize()];
  });
  assert.deepEqual(state,[1,true,true,'Group','沿海岸步道前往灯塔',18]);
}
