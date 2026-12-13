// Curator. The producer subprocess gets only {sources, stage} on stdin.
// The paired review has access to the archived tool endpoints, never the P06 scorer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config, pins, local as undo } from '../undo-baseline/setup.mjs';
import { readsMatch, projection } from '../undo-baseline/engines.mjs';
import { hash, read, unseal } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { producerSha256 } from './packet.mjs';
import { assertMatch, paired, validate } from './handoff.mjs';
import { fileURLToPath } from 'node:url';

export const local=n=>fileURLToPath(new URL(n,import.meta.url));
const text=n=>readFileSync(local(n),'utf8');
const source=(path,n)=>({path,text:text(n)});
const stage=(task,settleMs=null)=>({kind:'observed-boundary',scope:'ended',task,durationMs:null,settleMs});
const noTimeline={timeline:null,profiles:[]};

export function history(row) {
  const {context,runs}=row;
  const heaps=projection(context,'series');
  const [b,supp]=runs.slice(2);
  assert.deepEqual([b.mode,supp.mode],['candidates','unbound-object']);
  const profiles=[b,supp].map(r=>{
    assert.deepEqual(r.consumed,heaps);
    assert.ok(r.verified && readsMatch(heaps,r.passes));
    assert.equal(r.input,digest({...context,heaps}));
    return {mode:r.mode,completion:r.data.completion,endpoints:r.data.endpoints,
      reportHash:r.data.reportHash};
  });
  return {timeline:{input:b.input,heaps,actions:context.actions,bundle:context.bundle,
    epoch:context.epoch,budget:context.budget},profiles};
}

export function cases(){
  assert.equal(producerSha256,'a8d3824ef1ec14e390961f7268416d0e188ed0746194319a8d8dc031d6797349');
  assert.equal(hash(local('handoff.mjs')),'829ca01b2fb117f50590111689b46333b664542db249307f414044dbfbd583b5');
  assert.equal(hash(local('PLAN.md')),'708b59494b573fb78bca1e2c605319ca6232e184996e7b3881d46fa8600177cf');
  const path=local('../second-owner/results.json');
  assert.equal(hash(path),'f2fe4ca2357143eecd112b34a2aa05f928b085e9b8eb4bbf204de128c81d6601');
  const previous=read(path);
  assert.equal(hash(local('../second-owner/panel.ts')),previous.source);
  const items=previous.rows.map(({afterClose},i)=>({
    id:'local-'+i,...noTimeline,
    input:{sources:[source('component.ts','../second-owner/panel.ts')],stage:stage(afterClose.response===null?'pending':'settled')}
  }));
  const contract=read(local('fixtures/stage.json'));
  const extracted=['view.ts','store.ts'].map(n=>source(n,'fixtures/'+n));
  items.push({id:'extracted',...noTimeline,input:{sources:extracted,stage:contract}});
  const released=structuredClone(extracted);
  released[1].text=released[1].text.replace(/}\s*$/,"  dest.delete('current')\n}\n");
  items.push({id:'released',...noTimeline,input:{sources:released,stage:contract}});
  assert.equal(pins()['manifest.json'],'42ff3ceb8f06d62bd6fe4adbd22bad1006dc5cc57d5495c3a35c0a1250af87ea');
  const evidence=undo('evidence');
  assert.equal(hash(join(evidence,'predictions.json')),'b9a5d73af390d057bc0cb94fa2c1b611b4730b69a842dcb588b76ff2d391ab99');
  const captured=unseal(evidence,'predictions');
  for(const [i,v] of config.variants.entries()){
    const modules=[source('yundomanager.ts','../undo-baseline/upstream/'+v.name+'.ts'),
      source('ybinding.ts','../undo-baseline/upstream/ybinding.ts')];
    items.push({id:'public-'+i,...history(captured[i]),
      input:{sources:modules,stage:stage('settled',config.workflow.gc*config.workflow.settleMs)}});
  }
  return items;
}

export function review(dir,items) {
  const rows=items.map(({input,id,timeline,profiles},i)=>{
    const name='packet-'+i;
    const packet=unseal(dir,name);
    validate(input,packet);
    const bytes=readFileSync(join(dir,name+'.json'));
    const receipt=profiles.map(profile=>paired({input,timeline,profile},bytes));
    if(profiles.length) assertMatch(receipt);
    const {records,typeErrors,opaqueImports}=packet.index;
    return {id,file:name+'.json',common:packet.projection.inputSha256,sha256:hash(join(dir,name+'.json')),
      bytes:bytes.length,stage:input.stage,typeErrors,opaqueImports,
      promoted:records.filter(r=>r.status==='possible-escape').length,
      released:records.filter(r=>r.release).length,unknown:packet.projection.hints.filter(h=>h.status==='unknown').length,
      sites:records.map(r=>[input.sources[packet.index.files.findIndex(s=>s.fileSha256===r.site.fileSha256)].path,
        r.site.line,r.site.column,r.reason]),
      timeline,profiles:profiles.map(p=>[p.mode,p.completion]),receipt};
  });
  assert.equal(rows[0].sha256,rows[1].sha256,'External release is outside the producer input');
  return {version:'source-transfer-1',producerSha256,rows,status:'handoff-only',
    engineReruns:0,selectionScore:null,repairScore:null,comparable:false,investment:null};
}
