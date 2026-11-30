import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixture} from './helpers/incoming-oracle.mjs';
import {buildIncomingIndex} from '../src/incoming-index.mjs';
import {ownershipRun, finishOwnership} from '../src/aba-ownership.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const stages = ['baseline','back','back','back','followup'];
function snapshot(phase, options) {
  const {offset=0, alternative='element', renamed=false, rootType='object', restore=true, peerGone=true}=options;
  const ids=[1,2,3,4,5,6];
  if(phase!=='baseline')ids.push(7);
  if(phase==='active'||(phase!=='baseline'&&!peerGone))ids.push(8);
  const nodes=ids.map(id=>({id:id+offset,name:renamed?'another spelling':'same spelling',type:id===1?rootType:'object'}));
  const edges=[];
  function edge(from,to,name,type='property'){edges.push({from:from+offset,to:to+offset,name,type});}
  edge(1,2,renamed?'one':'temporary');
  edge(1,3,renamed?'two':'registry');
  if(phase==='active') {edge(2,7,0,'element');edge(2,8,1,'element');}
  else {if(restore||phase==='baseline')edge(2,4,0,'element');edge(2,5,1,'element');}
  if(phase!=='baseline') {
    edge(3,7,alternative==='element'?0:'data',alternative);
    edge(7,6,'__proto__');
  }
  if(phase==='active'){edge(3,8,1,'element');edge(8,6,'__proto__');}
  return {ids:nodes.map(n=>n.id),heap:fixture(renamed?nodes.reverse():nodes,edges,renamed)};
}
async function trace(t,options={}) {
  const dir=await mkdtemp(join(tmpdir(),'ordinary-aba-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const epochId='local-session',points=[],indexes=[],bytes=[],heaps=[];
  for(const [i,phase] of stages.entries()){
    const snap=snapshot(phase,options),data=Buffer.from(JSON.stringify(snap.heap)),path=i+'.json';
    await writeFile(join(dir,path),data);heaps.push(snap.heap);bytes.push(data);
    points.push({phase,cycle:Math.min(i,3),epochId,path,sha256:digest(data)});
    indexes.push({allIds:new Set(snap.ids)});
  }
  const active=snapshot('active',options).heap;
  if(options.overBudget)active.snapshot.edge_count=200001;
  const activeBytes=Buffer.from(JSON.stringify(active));await writeFile(join(dir,'active.json'),activeBytes);
  const descriptor={phase:'active',cycle:1,epochId,path:'active.json',sha256:digest(activeBytes)};
  const series={identity:{epochId},rootIds:[1+(options.offset??0)],points,abaActive:descriptor};
  if(options.tamper==='active')descriptor.sha256='c'.repeat(64);
  if(options.tamper==='post')points[2].sha256='c'.repeat(64);
  if(options.tamper==='epoch')descriptor.epochId+='-different';
  if(options.tamper==='missing')delete series.abaActive;
  const run=ownershipRun(series,join(dir,'series.json'),!!options.cold);
  heaps.forEach((h,i)=>{run.bind(bytes[i],i);run.stage(h,buildIncomingIndex(h));});
  return run.compare(indexes);
}
test('two literal owners, exact restoration and a genuinely released peer form a bounded witness',async t=>{
  for(const cold of [false,true])for(const renamed of [false,true]){
    const offset=renamed?8100:0,result=await trace(t,{cold,renamed,offset});
    assert.equal(result.reason,null);assert.equal(result.witnesses.length,1);
    const [w]=result.witnesses;assert.equal(w.target,7+offset);
    assert.equal(w.releasedPeers[0].id,8+offset);assert.equal(w.releasedPeers[0].absentAtFollowup,true);
    assert.equal(w.after.length,4);assert.ok(w.after.every(p=>p.restored===4+offset&&p.retained===7+offset));
    assert.equal(result.work.decoderRecords,cold?result.work.declaredActiveNodes+result.work.declaredActiveEdges:0);
    const ranking={ranked:[{nodeId:1000}],unranked:[{nodeId:7+offset}]},original=structuredClone(ranking);
    finishOwnership(result,ranking,12);assert.deepEqual(ranking,original);
    assert.deepEqual(result.challenger.added,[{nodeId:7+offset,tie:[2,2]}]);assert.ok(result.work.totalGraphWork<=200000);
    assert.ok(result.work.coldRecordCeiling>=result.work.totalGraphWork);
  }
});
test('weak, shortcut, internal and nonapplication roots do not certify ownership',async t=>{
  for(const alternative of ['weak','internal','shortcut']){
    const r=await trace(t,{alternative});assert.equal(r.witnesses.length,0);assert.equal(r.reason,'no-complete-restoration-with-released-peer');
  }
  const native=await trace(t,{rootType:'synthetic'});assert.equal(native.reason,'no-declared-ordinary-object-root');
});
test('missing return or a peer still present cannot establish the matched release',async t=>{
  for(const changes of [{restore:false},{peerGone:false}])assert.equal((await trace(t,changes)).witnesses.length,0);
});
test('bad digests, epoch and absent phase cannot produce a witness',async t=>{
  const reasons={active:'active-digest-mismatch',post:'ordinary-stage-digest-mismatch',epoch:'unbound-ordinary-aba-input',missing:'ordinary-active-checkpoint-missing'};
  for(const [tamper,reason] of Object.entries(reasons)){
    const r=await trace(t,{tamper});assert.equal(r.reason,reason);assert.deepEqual(r.witnesses,[]);
  }
});
test('strict cold cap rejects an oversized declared edge table before decoding it',async t=>{
  const r=await trace(t,{cold:true,overBudget:true});assert.equal(r.reason,'cold-active-decoder-budget');
  assert.equal(r.work.activeBytes,0);assert.equal(r.work.decoderRecords,0);assert.ok(r.work.headerBytes>0);
});
test('exploratory ties preserve the original prefix and disclose every excluded witness',()=>{
  const original={ranked:[{nodeId:40}],unranked:[{nodeId:8},{nodeId:7}]};
  const proof={work:{charged:100},witnesses:[{target:7},{target:8},{target:9}]};
  const result=finishOwnership(proof,original,30);assert.deepEqual(result.challenger.unchangedPrefix,[40]);
  assert.deepEqual(result.challenger.added.map(x=>x.tie),[[2,3],[2,3]]);
  assert.deepEqual(result.challenger.outsideSelection,[9]);assert.equal(result.work.totalGraphWork,130);
});
