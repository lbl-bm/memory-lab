import assert from 'node:assert/strict';
import { Session } from 'node:inspector/promises';
import { writeHeapSnapshot } from 'node:v8';
import { statSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';
import { save, hash } from '../../src/experiment/io.mjs';
import { config, name } from './setup.mjs';

const errors=[];
const consoleBridge=new VirtualConsole();
consoleBridge.on('jsdomError',e=>errors.push(e.message));
const {window}=new JSDOM('<!doctype html><body></body>',{pretendToBeVisual:true,virtualConsole:consoleBridge});
// jsdom has no text layout. Match its zero geometry for elements, on both builds.
window.Range.prototype.getClientRects ??= () => [];
window.Range.prototype.getBoundingClientRect ??= () => new window.DOMRect();
for (const key of ['document','Window','window','MutationObserver','HTMLElement','Node','navigator','getComputedStyle'])
  Object.defineProperty(globalThis,key,{configurable:true,value:window[key]});
const {ybinding,ySyncFacet,yUndoManager,EditorView,Doc,UndoManager}=await import(pathToFileURL(resolve('component.mjs')));
const measured=process.argv[2]==='capture';
const params=config.workflow;
const doc=new Doc(), text=doc.getText('cell');
text.insert(0,params.initial);
const manager=new UndoManager(text,{captureTimeout:0});
const views=[], subjects=[], proofs=[], actions=[];
let late;
const session=new Session();
if(measured){session.connect(); await session.post('HeapProfiler.enable');}

function mount() {
  return new EditorView({doc:text.toString(),extensions:[ybinding({ytext:text,undoManager:manager})],parent:document.body});
}
function add(view,char) {
  view.dispatch({changes:{from:view.state.doc.length,insert:char}});
}
function setup() {
  for(let n=0;n<=params.rounds;n++){
    const view=mount();
    view.dispatch({selection:{anchor:params.selection}});
    views.push(view);
  }
  for(const c of params.edits) add(views.at(-1),c);
  assert.ok(manager.undo());
  assert.equal(text.toString(),params.expected);
  assert.deepEqual(stacks().map(s=>s.length),[1,1]);
  late=mount();
  for(const v of [...views,late]) {
    const plugin=v.plugin(yUndoManager);
    assert.ok(plugin);
    subjects.push({view:new WeakRef(v),plugin:new WeakRef(plugin)});
  }
}
function stacks() { return [manager.undoStack,manager.redoStack]; }
function checkPeers() {
  for (const v of views) {
    assert.equal(v.state.doc.toString(),text.toString());
    assert.ok(v.dom.isConnected && v.plugin(yUndoManager));
  }
}
function action(i) {
  views[i].dispatch({selection:{anchor:2}});
  assert.equal(views[i].state.selection.main.anchor,2);
}
function dispose(view) {
  const conf=view.state.facet(ySyncFacet);
  const p=view.plugin(yUndoManager);
  const pairs=[['stack-item-added',p._onStackItemAdded],['stack-item-popped',p._onStackItemPopped]];
  for(const [event,fn] of pairs) assert.ok(manager._observers.get(event)?.has(fn));
  assert.ok(manager.trackedOrigins.has(conf));
  view.destroy();
  for(const [event,fn] of pairs) assert.ok(!manager._observers.get(event)?.has(fn));
  assert.ok(!view.dom.isConnected && !manager.trackedOrigins.has(conf));
}
function replace(i) {
  dispose(views[i]);
  if(i===0){dispose(late); late=null;}
  views[i]=mount();
  views[i].dispatch({selection:{anchor:params.selection}});
  checkPeers();
  assert.equal(text.toString(),params.expected);
  actions.push({cycle:i+1,originRemoved:true,callbacksRemoved:2,connected:views.length,content:text.toString()});
}
function state() {
  return subjects.map(({plugin,view})=>{
    const p=plugin.deref();
    return {plugin:!!p,view:!!view.deref(),keys:stacks().map(stack=>stack.filter(item=>p && item.meta.has(p)).length)};
  });
}
async function settle() {
  for(let i=0;i<params.gc;i++){await wait(params.settleMs);global.gc();}
  assert.deepEqual(errors,[]);
}
async function id(value) {
  globalThis.__subject=value;
  try {
    const {result}=await session.post('Runtime.evaluate',{expression:'globalThis.__subject',objectGroup:'ids'});
    const {heapSnapshotObjectId}=await session.post('HeapProfiler.getHeapObjectId',{objectId:result.objectId});
    assert.ok(Number(heapSnapshotObjectId)>0);
    return Number(heapSnapshotObjectId);
  } finally {delete globalThis.__subject;}
}
async function identities() {
  const records=[];
  for(const s of subjects) records.push({plugin:await id(s.plugin.deref()),view:await id(s.view.deref())});
  const history=[];
  for(const stack of stacks()) history.push({array:await id(stack),item:await id(stack[0]),map:await id(stack[0].meta)});
  const owner=await id(manager);
  await session.post('Runtime.releaseObjectGroup',{objectGroup:'ids'});
  return {records,history,owner};
}
let ids;
async function checkpoint(phase,cycle) {
  await settle();
  const point={phase,cycle};
  if(measured){
    const path=name(phase,cycle);
    writeHeapSnapshot(path);
    point.bytes=statSync(path).size;
    point.sha256=hash(path);
    if(phase==='baseline') ids=await identities();
  }
  proofs.push({...point,state:state()});
}
function cut(index) {
  const key=subjects[0].plugin.deref();
  return key ? stacks()[index][0].meta.delete(key) : false;
}
function reuse() {
  const peer=views.at(-1);
  const sequence=[];
  function record() {checkPeers();sequence.push([text.toString(),peer.state.selection.main.anchor]);}
  assert.ok(manager.redo()); record();
  assert.ok(manager.undo()); record();
  add(peer,'Z');record();
  assert.ok(manager.undo());record();
  assert.ok(manager.redo());record();
  assert.deepEqual(sequence.map(x=>x[0]),['abcXY','abcX','abcXZ','abcX','abcXZ']);
  assert.equal(sequence[0][1],params.selection);
  assert.equal(sequence[1][1],params.selection);
  return sequence;
}
setup();
await checkpoint('baseline',0);
for(let i=0;i<params.rounds;i++){
  action(i);
  if(i===params.rounds-1) await checkpoint('target',i+1);
  replace(i);
  await checkpoint('back',i+1);
}
await checkpoint('followup',params.rounds);
if(measured) session.disconnect();
await settle();
const sham=state();
const intervention=[];
for(let i=0;i<2;i++){
  const removed=cut(i);
  await settle();
  intervention.push({removed,state:state()});
}
const feedback=reuse();
await settle();
save(measured?'observed.json':'bare.json',{ids,actions,proofs,sham,intervention,feedback,errors});
for(const v of views) v.destroy();
manager.destroy();doc.destroy();window.close();
