// External review only. A payload is an existing engine result plus the same common inputs,
// with or without the independent packet. No engine receives a new flag or synthetic score.
import assert from 'node:assert/strict';
import { digest } from '../../src/experiment/protocol.mjs';
import { common, exact, limits } from './project.mjs';
import { producerSha256 } from './packet.mjs';
import { sha256 } from '../../src/heap-identity.mjs';

export function validate(input,packet) {
  exact(packet,'version projection index');
  assert.equal(packet.version,'memsafe-handoff-1');
  const {index,projection:p}=packet;
  exact(index,'files stage typescript node opaqueImports typeErrors records');
  exact(p,'version inputSha256 indexSha256 producerSha256 limits hints');
  assert.equal(p.version,'memsafe-v1');
  const info=common(input);
  assert.deepEqual([index.files,index.stage],[info.files,info.stage]);
  assert.equal(p.inputSha256,digest(info));
  assert.equal(p.producerSha256,producerSha256);
  assert.equal(p.indexSha256,digest(index));
  assert.deepEqual(p.limits,limits);
  assert.ok(index.records.length<=64);
  const expected=[];
  for(const r of index.records){
    exact(r,'entry site flow root storage slot reason release status');
    assert.ok(['possible-escape','unknown'].includes(r.status));
    assert.ok(r.flow.length>0 && r.flow.length<=32);
    assert.deepEqual(r.flow.at(-1),r.site);
    for(const point of [...r.flow,r.entry,r.root,r.release].filter(Boolean)){
      exact(point,'fileSha256 symbolId line column op');
      const i=info.files.findIndex(f=>f.fileSha256===point.fileSha256);
      assert.ok(i>=0);
      assert.match(point.symbolId,/^[0-9a-f]{64}$/);
      assert.ok(['alias','capture','field-write','call','return','unknown'].includes(point.op));
      assert.ok(Number.isSafeInteger(point.line) && point.line>0);
      const line=input.sources[i].text.split(/\r?\n/)[point.line-1];
      assert.ok(line!==undefined && Number.isSafeInteger(point.column) && point.column>0 && point.column<=line.length+1);
    }
    if(r.reason==='same-slot-release'){
      assert.ok(r.release && r.root && r.status==='unknown');
      continue;
    }
    const possible=r.status==='possible-escape';
    if(possible){
      assert.ok(r.root && r.slot!==null && r.release===null && r.site.op==='field-write');
      assert.ok(!index.typeErrors && info.stage.kind!=='unknown' && info.stage.scope==='ended' && info.stage.task==='settled');
    }
    expected.push({flow:r.flow.map(({column,...s})=>s),status:r.status,
      constraint:possible?info.stage.kind:'unknown',evidenceSha256:possible?digest(info.stage):null});
  }
  assert.deepEqual(p.hints,expected);
}

export function receive({input,timeline,profile,packetBytes}) {
  const info=common(input);
  const result={common:digest({info,timeline}),profile:digest(profile),bytes:null,sha256:null,possible:null};
  if(packetBytes!==null){
    const packet=JSON.parse(packetBytes);
    validate(input,packet);
    result.sha256=sha256(packetBytes);
    result.bytes=packetBytes.length;
    result.possible=packet.projection.hints.filter(h=>h.status==='possible-escape').length;
  }
  // Historical endpoints contain V8 IDs only. The static symbols live in a
  // different namespace. Never join by rank, constructor text or source proximity.
  return {...result,status:'handoff-read',sourceSelection:profile===null?'unrun':'abstain',
    reason:profile===null?'no-engine-input':result.possible===0?'no-promoted-flow':'no-identity-to-write-binding',
    engineRerun:false,diagnosis:null,safeRepair:null,score:null};
}

export function paired(request,packetBytes) {
  const base=receive({...request,packetBytes:null});
  const plus=receive({...request,packetBytes});
  assert.equal(base.common,plus.common);
  assert.equal(base.profile,plus.profile);
  return {base,plus};
}

export function assertMatch(rows) {
  assert.ok(rows.length>=2);
  for(const {base,plus} of rows){
    assert.equal(base.common,rows[0].base.common);
    assert.equal(base.common,plus.common);
    assert.equal(base.profile,plus.profile);
    assert.equal(base.sha256,null);
    assert.equal(base.bytes,null);
    assert.ok(plus.bytes>0);
    assert.equal(plus.sha256,rows[0].plus.sha256);
    assert.equal(plus.bytes,rows[0].plus.bytes);
  }
}
