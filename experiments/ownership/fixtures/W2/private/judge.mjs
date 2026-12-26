import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,assertBaseline,peer} from '../public/scenario.mjs';

export function subject(role){
  const canvas=globalThis.lab.services().get('poster');
  const [stripe,title,stage]=canvas.getObjects();
  const opened=role==='opened';
  if(canvas.size()!==(opened?3:2)||!canvas.lowerCanvasEl.isConnected||
    stripe.type!=='rect'||title.type!=='i-text'||title.canvas!==canvas||
    title.text!=='RIVER FEST'||title.fill!=='#213a57')throw Error('poster changed');
  if(opened){
    if(!stage||stage===title||stage.type!=='i-text'||stage.canvas!==canvas||
      stage.constructor!==title.constructor||stage!==canvas.getActiveObject()||
      !/^STAGE [1-9]\d*$/.test(stage.text)||stage.fill!=='#b63c25')throw Error('session selection');
    return stage;
  }
  if(canvas.getActiveObject())throw Error('unexpected selection');
  return title;
}
export async function back(page,n){
  await ui.back(page,n);
  const state=await page.evaluate(()=>{
    const canvas=globalThis.lab.services().get('poster');
    return [canvas.getObjects().map(o=>o.type),canvas.item(1).text,!!canvas.getActiveObject()];
  });
  assert.deepEqual(state,[['rect','i-text'],'RIVER FEST',false]);
}
