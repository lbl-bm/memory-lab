import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const sheets=globalThis.lab.services().get('sheets');
  const secondary=role==='opened';
  const day=secondary?'yesterday':'today';
  const grid=sheets.get(day);
  const grouping=grid.getPluginByName('DraggableGrouping');
  const panel=grid.getPreHeaderPanel();
  const control=grouping._droppableInstance;
  const area=document.querySelector('#'+day+' .slick-dropzone');
  if(sheets.size!==(secondary?2:1)||grouping._grid!==grid||!area?.isConnected||
    area!==panel||grouping._dropzoneElm!==area||control.el!==panel||
    Sortable.get(panel)!==control||!(control instanceof Sortable)||
    control===grouping._sortableLeftInstance||control===grouping._sortableRightInstance||
    grid.getData().getGroups().length!==(secondary?2:0))throw Error('inactive grouping control');
  return control;
}
export async function back(page,n){
  await ui.back(page,n);
  assert.deepEqual(await page.evaluate(()=>Array.from(globalThis.lab.services().get('sheets').keys())),['today']);
}
