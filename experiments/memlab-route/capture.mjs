// Loaded only by the exported hosts. No application or probe rewrite.
import { writeFileSync, mkdirSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { hash } from '../../src/config.mjs';

const base = process.env.ROUTE_BATCH;
const heap = process.env.ROUTE_HEAP === 'yes';
const { snapshot } = await import(pathToFileURL(join(base,'snapshot.mjs')));
const runs = new WeakMap();
const isolate = async cdp => (await cdp.send('Runtime.getIsolateId')).id;
const elapsed = start => Math.round(performance.now() - start);
const put = (path,value) => writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx'});

export async function capture(cdp, phase, name) {
  if (phase === 'A') {
    assert.match(name,/^(?:(?:before|fixed)-)?(?:off|on)-[123]$/);
    const dir = join(base,'sidecars',name);
    mkdirSync(dir);
    const {arguments:args} = await cdp.send('Browser.getBrowserCommandLine');
    const profile = args.find(x=>x.startsWith('--user-data-dir='));
    assert.ok(profile && !args.includes('--no-sandbox'));
    runs.set(cdp,{dir,name,profile:hash(profile),isolate:await isolate(cdp),shots:[]});
  }
  const run = runs.get(cdp);
  assert.ok(run && run.isolate === await isolate(cdp));
  if (!heap) return;
  assert.equal(phase,['A','B','F'][run.shots.length]);
  const tmp = join(base,'scratch',run.name);
  if (phase === 'A') mkdirSync(tmp);
  const disk = statfsSync(tmp);
  assert.ok(disk.bavail*disk.bsize > 2*1024**3,'insufficient free space for triplet');
  const start = performance.now();
  const {bytes,sha256} = await snapshot(cdp,join(tmp,phase+'.heapsnapshot'),256*1024**2);
  run.shots.push({phase,bytes,sha256,ms:elapsed(start)});
}

// Take no new references to the subjects. The table contains only the original
// WeakRef objects. Its weak targets will be inspected offline, never as retainers.
async function heapId(cdp,objectId) {
  const id = Number((await cdp.send('HeapProfiler.getHeapObjectId',{objectId})).heapSnapshotObjectId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function bridge(cdp, meta, observer) {
  const objectGroup = 'memory-lab-receipt';
  try {
    const evaluate = async expression => {
      const res = await cdp.send('Runtime.evaluate',{expression,objectGroup,silent:true});
      assert.ok(!res.exceptionDetails && res.result.objectId);
      return res.result.objectId;
    };
    meta.table = await heapId(cdp,await evaluate('globalThis.__mlRouteRefs'));
    assert.ok(meta.table);
    if (meta.native) {
      const keys = [...new Set(meta.native.resources.flatMap(r=>[r.callbackId,r.wrapperId]).filter(Boolean))];
      assert.ok(keys.length <= 160);
      const objectId = await evaluate(JSON.stringify(keys)+'.map(key=>'+observer+'.resolve(key))');
      const {result} = await cdp.send('Runtime.getProperties',{objectId,ownProperties:true});
      meta.nativeIds = {};
      for (const [i,key] of keys.entries()) {
        const remote = result.find(r=>r.name===String(i))?.value?.objectId;
        meta.nativeIds[key] = remote ? await heapId(cdp,remote) : null;
      }
    }
  } finally {
    await cdp.send('Runtime.releaseObjectGroup',{objectGroup});
  }
  // Enable the debugger only after the final snapshot and the one terminal
  // read. Match generated-script hints by id and served source digest.
  const scripts = [];
  const collect = ({scriptId,url}) => {
    if (/^http:\/\/127\.0\.0\.1:\d+\/.*\.m?js$/.test(url)) scripts.push({scriptId,file:new URL(url).pathname});
  };
  cdp.on('Debugger.scriptParsed',collect);
  try {
    await cdp.send('Debugger.enable');
    for (const s of scripts) {
      const {scriptSource} = await cdp.send('Debugger.getScriptSource',{scriptId:s.scriptId});
      s.sha256 = hash(scriptSource);
    }
    meta.scripts = scripts;
  } finally {
    cdp.off('Debugger.scriptParsed',collect);
    await cdp.send('Debugger.disable');
  }
}

export async function terminal(cdp) {
  const start = performance.now();
  const {dir,...meta} = runs.get(cdp);
  assert.equal(meta.isolate,await isolate(cdp));
  assert.equal(meta.shots.length,heap?3:0);
  const observer = '(globalThis.probe?.observer ?? globalThis.lab?.observer)';
  if (meta.name.includes('on-')) {
    const {result,exceptionDetails} = await cdp.send('Runtime.evaluate',{
      expression:observer+'.report()',returnByValue:true,silent:true
    });
    assert.ok(!exceptionDetails && result.value?.resources.length <= 80);
    const {resources,events,coverage,epochId,declarations} = result.value;
    meta.native = {resources,events,coverage,epochId,declarations};
  }
  if (heap) await bridge(cdp,meta,observer);
  meta.bridgeMs = elapsed(start);
  put(join(dir,'capture.json'),meta);
}
