export const name='OpenLayers map open, wheel zoom and close';
export async function setup(page) {
  await page.getByRole('button', {name:'Open map'}).waitFor();
  if (!await page.evaluate(()=>typeof globalThis.readDemoZoom==='function')) throw Error('map bundle did not execute');
}
async function countKeys(page) {
  const session=await page.context().newCDPSession(page);
  try {
    const {result}=await session.send('Runtime.evaluate',{expression:'document'});
    try {
      const {listeners}=await session.send('DOMDebugger.getEventListeners',{objectId:result.objectId});
      return ['keydown','keyup'].map(type=>listeners.filter(x=>x.type===type).length);
    } finally { await session.send('Runtime.releaseObject',{objectId:result.objectId}); }
  } finally { await session.detach(); }
}
export async function action(page) {
  const before=await countKeys(page);
  await page.getByRole('button',{name:'Open map'}).click();
  const viewport=page.locator('#map .ol-viewport');
  await viewport.waitFor({state:'visible'});
  const after=await countKeys(page);
  if (after.some((x,i)=>x-before[i]!==1)) throw Error('expected active keydown and keyup registrations');
  if (await page.evaluate(()=>globalThis.readDemoZoom())!==2) throw Error('wrong initial zoom');
  await viewport.hover();
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(()=>{const z=globalThis.readDemoZoom();return Number.isFinite(z)&&z>2.05;},null,{timeout:4000});
  return {opened:true,activeKeyPair:true,realWheelZoom:true};
}
export async function back(page) {
  await page.getByRole('button',{name:'Close map'}).click();
  return assertBaseline(page);
}
export async function assertBaseline(page) {
  if (await page.locator('#map .ol-viewport').count()!==0 || await page.getByRole('status').textContent()!=='Closed')
    throw Error('map not closed');
  return {closed:true,viewportCount:0};
}
export async function followup(page) {
  await new Promise(resolve=>setTimeout(resolve,200));
  return assertBaseline(page);
}
export async function observe(page) {
  const [down,up]=await countKeys(page);
  return {documentKeyListeners:down+up};
}
