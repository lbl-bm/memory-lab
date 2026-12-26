import assert from 'node:assert/strict';
import * as ui from '../public/scenario.mjs';
export {assertBaseline,peer} from '../public/scenario.mjs';

export async function setup(page){
  await ui.setup(page);
  await page.evaluate(()=>{
    const current=globalThis.lab.services().get('map').activeLayer.children.current.firstChild;
    globalThis.__routeCheck={peer:new WeakRef(current),seen:new WeakSet([current])};
  });
}
export function subject(role){
  const map=globalThis.lab.services().get('map');
  const layer=map.activeLayer,groups=layer.children;
  const opened=role==='opened';
  if(map.layers.length!==1||map.layers[0]!==layer||!map.view.element.isConnected||
    groups.length!==(opened?2:1)||groups.current!==groups[0]||groups.option!==groups[1])
    throw Error('unexpected scene');
  const lines=groups.map((group,i)=>{
    const [line,,,label]=group.children;
    if(group.className!=='Group'||group.children.length!==4||group.parent!==layer||
      line.className!=='Path'||line.parent!==group||line.project!==map||!line.isInserted()||
      line.segments.length!==3||line.segments[1].path!==line||line.segments[1].point.x!==340||
      line.segments[1].point.y!==(i?290:50)||line.firstSegment.point.y!==(i?250:90)||
      (i?!/^方案 [1-9]\d*$/.test(label.content):label.content!=='现行线'))
      throw Error('invalid route');
    return line;
  });
  const [current,option]=lines;
  if(current!==globalThis.__routeCheck.peer.deref())throw Error('resident route changed');
  if(opened&&(option===current||option.constructor!==current.constructor||
    !option.segments[1].selected||!option.selected))throw Error('preview edit missing');
  const selected=map.selectedItems;
  if(selected.length!==lines.filter(line=>line.selected).length||
    lines.some(line=>selected.includes(line)!==line.selected))
    throw Error('incorrect active selection');
  return opened?option:current;
}
export async function action(page,n){
  await ui.action(page,n);
  const route=await page.evaluateHandle(subject,'opened');
  try{
    await page.evaluate(line=>{
      const check=globalThis.__routeCheck;
      if(check.seen.has(line))throw Error('reused route');
      check.seen.add(line);
      check.active=new WeakRef(line);
    },route);
  }finally{await route.dispose();}
}
export async function back(page,n){
  await ui.back(page,n);
  assert.equal(await page.evaluate(()=>{
    const line=globalThis.__routeCheck.active.deref();
    return !line||!line.isInserted();
  }),true);
  const peer=await page.evaluateHandle(subject,'peer');
  await peer.dispose();
}
