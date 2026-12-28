import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {setup,action,peer,assertBaseline} from '../public/scenario.mjs';
export function subject(role){
  const documents=globalThis.lab.services().get('documents');
  const secondary=role==='opened',id=secondary?'previous':'current';
  const {editor,pane,ui}=documents.get(id);
  const zone=ui.nodes.redactor;
  if(documents.size!==(secondary?2:1)||pane!==document.querySelector('#'+id)||
    editor.configuration.holder!==pane.querySelector('.sheet')||
    !(zone instanceof HTMLDivElement)||!zone.isConnected||zone!==editor.ui.nodes.redactor||
    zone!==pane.querySelector('.codex-editor__redactor')||zone.parentElement!==ui.nodes.wrapper||
    zone.querySelectorAll('.ce-block').length!==3||editor.blocks.getBlocksCount()!==3)
    throw Error('inactive document');
  return zone;
}
export async function back(page,n){
  await ui.back(page,n);
  assert.deepEqual(await page.evaluate(()=>Array.from(globalThis.lab.services().get('documents').keys())),['current']);
}
