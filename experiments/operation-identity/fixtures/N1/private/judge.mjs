export {setup,action,back,assertBaseline,peer} from '../public/scenario.mjs';
export function subject(role){
  const row=globalThis.lab.services().get('layout').root.contentItems[0];
  const group=row.contentItems[role==='opened'?2:0];
  const header=group.header;
  if(!group.isStack||header.parent!==group||!header.element[0].isConnected||
     header.activeContentItem!==group.contentItems[role==='opened'?1:0])throw Error('inactive stack');
  return header;
}
