import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scan } from '../toolbox/memsafe/packet.mjs';
import { unknown, common } from '../toolbox/memsafe/project.mjs';
import { digest } from '../toolbox/memsafe/digest.mjs';

const load=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const file=(path,text)=>({path,text});
const closed=JSON.parse(load('toolbox/memsafe/fixtures/stage.json'));
const panel=[file('panel.ts',load('experiments/second-owner/panel.ts'))];
const extracted=['view.ts','store.ts'].map(name=>file(name,load('toolbox/memsafe/fixtures/'+name)));
const hits=packet=>packet.index.records.filter(r=>r.status==='possible-escape');

test('second owner is visible despite local subscriber cleanup, task status gates promotion',()=>{
  const done=scan({sources:panel,stage:{...closed,kind:'observed-boundary'}});
  assert.equal(done.index.typeErrors,0);
  const [r]=hits(done);
  assert.deepEqual([r.site.line,r.site.column,r.root.line,r.storage,r.slot],[17,7,7,'native-map','A']);
  assert.equal(done.index.records[0].reason,'unresolved-call');
  const statuses=[unknown,{...closed,task:'pending'},{...closed,task:'timeout'},{...closed,scope:'active'}];
  for(const stage of statuses){
    const packet=scan({sources:panel,stage});
    assert.equal(hits(packet).length,0);
    assert.equal(packet.index.records.at(-1).site.line,17);
    assert.ok(packet.projection.hints.every(h=>h.constraint==='unknown' && h.evidenceSha256===null));
  }
});

test('resolved import, helper parameter, renamed lexical capture, root alias and store share a source proof',()=>{
  for(const sources of [extracted,extracted.map(s=>({...s,text:s.text.replaceAll('outbox','later').replaceAll('buffer','queue')
    .replaceAll('courier','ship').replaceAll('copy','clone').replaceAll('Card','DocumentTab')}))]){
    const p=scan({sources,stage:closed});
    assert.equal(p.index.typeErrors,0);
    assert.equal(p.projection.indexSha256,digest(p.index));
    assert.equal(p.projection.inputSha256,digest(common({sources,stage:closed})));
    assert.equal(hits(p).length,1);
    const [r]=hits(p);
    assert.deepEqual(r.flow.map(s=>s.op),['call','alias','call','alias','capture','alias','alias','field-write']);
    assert.deepEqual(r.flow.map(s=>s.line),[4,5,6,4,5,5,6,7]);
    assert.equal(r.root.fileSha256,p.index.files[1].fileSha256);
    assert.equal(r.entry.fileSha256,p.index.files[0].fileSha256);
    assert.equal(r.site.fileSha256,p.index.files[1].fileSha256);
    assert.equal(p.projection.hints[0].constraint,'explicit-protocol');
    assert.equal(p.projection.hints[0].evidenceSha256,digest(closed));
  }
});

test('only a proven exact release discharges a field or key, even across a second helper',()=>{
  const sources=[file('one.ts',`
    import {buffer,retire,active,other,mail} from './two'
    export class View {
      completed(){try {buffer(this)} finally {retire()}}
      wrongKey(){buffer(this); active.delete('other')}
      wrongOwner(){buffer(this); other.delete('work')}
      lookup(){buffer(this); active.has('work')}
      field(){mail.ref=this}
      balanced(){mail.ref=this; mail.ref=null}
      sometimes(b:boolean){buffer(this); if(b) retire()}
      bulk(){buffer(this); active.clear()}
      uncertain(k:string){buffer(this); active.delete(k)}
    }`),file('two.ts',`
    export const mail:{ref:object|null}={ref:null}
    export const active=new Map<string,object>()
    export const other=new Map<string,object>()
    export function buffer(x:object){active.set('work',x)}
    export function retire(){const r=active; r.delete('work')}`)];
  const p=scan({sources,stage:closed});
  assert.equal(p.index.typeErrors,0);
  assert.deepEqual(hits(p).map(r=>r.entry.line),[5,6,7,8]);
  assert.deepEqual(p.index.records.filter(r=>r.release).map(r=>[r.entry.line,r.release.line]),[[4,6],[9,9]]);
  assert.equal(p.index.records[4].storage,'plain-record');
  assert.equal(p.projection.hints.length,7);
  assert.ok(p.index.records.slice(-3).every(r=>!r.release && r.status==='unknown'));
});

test('same-spelled API, local shadow, dynamic slot, opaque callback and rebinding cannot certify a store',()=>{
  const sources=[file('cases.ts',`
    export const queue=new Map<string,object>()
    const harmless={set(_k:string,_v:object){}}
    declare function consume(x:object):void
    function move(x:object) { const cb=()=>x; x={}; queue.set('x',cb) }
    export class View {
      innocent(){harmless.set('k',this)}
      shadow(){const queue=new Map<string,object>();queue.set('k',this)}
      dynamic(k:string){queue.set(k,this)}
      opaque(){consume(this)}
      late(){move(this)}
      foreign(){queue.set('x',() => 42)}
    }`)];
  const p=scan({sources,stage:closed});
  assert.equal(p.index.typeErrors,0);
  assert.deepEqual(hits(p),[]);
  assert.ok(p.index.records.some(r=>r.reason==='dynamic-slot'));
  assert.ok(p.index.records.some(r=>r.reason==='unresolved-call'));
  assert.ok(p.index.records.some(r=>r.reason==='unresolved-owner'));
  assert.ok(p.index.records.some(r=>r.reason==='mutable-binding'));
});

test('ambiguity and extra oracle fields fail closed',()=>{
  const invalid=[file('a.ts',panel[0].text+'\nclass Other {}')];
  assert.equal(scan({sources:invalid,stage:closed}).index.records.at(-1).reason,'unbound-receiver');
  assert.throws(()=>common({sources:panel,stage:{...closed,answer:17}}));
  assert.throws(()=>common({sources:[...panel,...panel],stage:closed}));
  assert.throws(()=>common({sources:[file('../outside.ts','')],stage:closed}));
  assert.throws(()=>common({sources:panel,stage:closed,expected:'A'}));
});
