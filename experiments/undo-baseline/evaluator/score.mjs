import assert from 'node:assert/strict';
import { digest } from '../../../src/experiment/protocol.mjs';
import { config } from '../setup.mjs';
import { jobs,projection,readsMatch } from '../engines.mjs';

const live={plugin:true,view:true,keys:[1,1]};
const gone={plugin:false,view:false,keys:[0,0]};
const late={plugin:true,view:true,keys:[0,0]};

function checkPath(p,ids) {
  const [owner,key,array,idx,item,meta,map,table,storage,slot,plugin,field,view]=p;
  const h=ids.history[['undoStack','redoStack'].indexOf(key)];
  assert.ok(h && Number.isSafeInteger(storage) && storage>0);
  assert.deepEqual([owner,array,idx,item,meta,map,table,field],[ids.owner,h.array,0,h.item,'meta',h.map,'table','_view']);
  assert.match(slot,/^\d+$/);
  assert.ok(ids.records.some(r=>r.plugin===plugin && r.view===view));
}

export function checkObservation(context,key) {
  const {ids,observations:o,evidence}=key;
  assert.equal(context.epoch,key.epoch);
  assert.equal(key.probeParity,true);
  assert.equal(ids.records.length,5);
  const values=ids.records.flatMap(x=>[x.plugin,x.view]);
  assert.equal(new Set(values).size,10);
  assert.ok(values.every(x=>Number.isSafeInteger(x) && x>0));
  assert.deepEqual(o.errors,[]);
  assert.deepEqual(o.proofs.map(p=>[p.phase,p.cycle]),config.checkpoints);
  assert.deepEqual(o.proofs[0].state,[live,live,live,live,late]);
  assert.deepEqual(evidence.map(e=>e.i),[0,4,5]);
  for(const proof of evidence) {
    assert.equal(proof.hash,context.heaps[proof.i].sha256);
    const {state}=o.proofs[proof.i];
    assert.deepEqual(proof.states,state.map(({plugin,view})=>({plugin,view})));
    for(const p of proof.paths) checkPath(p,ids);
    for(const [i,r] of ids.records.entries()){
      const present=['undoStack','redoStack'].map(k=>proof.paths.filter(p=>p[1]===k && p[10]===r.plugin).length);
      assert.deepEqual(present,state[i].keys);
    }
  }
  return o;
}

function assess(build,key) {
  const o=key.observations;
  const fixed=build==='fixed';
  const eq=(a,b)=>digest(a)===digest(b);
  const expected=n=>[0,1,2].map(i=>fixed && i<n?gone:live).concat(live,n?gone:late);
  const returns=o.proofs.filter(p=>p.phase==='back');
  const trajectory=returns.map(p=>p.state.slice(0,p.cycle).filter(s=>s.plugin && s.view).length);
  const phases=o.proofs.every((p,i)=>eq(p.state,expected([0,1,2,2,3,3][i])));
  const local=o.actions.length===3 && o.actions.every((a,i)=>a.cycle===i+1 && a.callbacksRemoved===2 &&
    a.originRemoved && a.connected===4 && a.content===config.workflow.expected);
  const unchanged=eq(o.sham,expected(3));
  const changes=o.intervention.map(e=>e.removed);
  const step1=fixed?gone:{...live,keys:[0,1]};
  const intervention=eq(changes,[!fixed,!fixed]) &&
    eq(o.intervention[0].state,[step1,...expected(3).slice(1)]) &&
    eq(o.intervention[1].state,[gone,...expected(3).slice(1)]);
  const healthy=eq(o.feedback,['abcXY','abcX','abcXZ','abcX','abcXZ'].map(t=>[t,1]));
  return {trajectory,phases,local,unchanged,changes,intervention,healthy,matched:phases&&local&&unchanged&&intervention&&healthy};
}

function report(context,run,job,target,peer,positive) {
  const [arm,mode,track]=job;
  assert.deepEqual([run.arm,run.mode,run.track],job);
  const heaps=projection(context,track);
  assert.deepEqual(run.consumed,heaps);
  assert.equal(run.input,digest({...context,heaps}));
  assert.equal(run.verified,readsMatch(heaps,run.passes));
  const reads=[...run.passes,...run.prefixes];
  assert.equal(run.allTouched,heaps.every((_,i)=>reads.some(r=>r.file==='s'+(i+1)+'.heapsnapshot')));
  for(const p of run.prefixes){
    const h=heaps.find((_,i)=>p.file==='s'+(i+1)+'.heapsnapshot');
    assert.ok(h && p.bytes>0 && p.bytes<h.bytes);
    assert.match(p.sha256,/^[0-9a-f]{64}$/);
  }
  const observed=run.allTouched && ['reported','abstain'].includes(run.status);
  const data=observed?run.data:null;
  if (data) assert.ok(data.endpoints.length<=config.budget.reportEndpoints);
  const index=fn=>data?.endpoints.findIndex(fn)+1 || null;
  return {arm,mode,track,status:run.status,allTouched:run.allTouched,fullRead:run.verified,
    completion:data?.completion ?? null,sampled:data?.sampled ?? null,wallMs:run.wallMs,
    fileBytes:heaps.reduce((n,h)=>n+h.bytes,0),observedReadBytes:reads.reduce((n,h)=>n+h.bytes,0),
    reportBytes:data?.reportBytes ?? null,reported:data?.reported ?? null,reviewed:data?.endpoints.length ?? null,
    targets:positive&&data?target.map(t=>({direct:index(e=>e.id===t.plugin),
      intermediate:arm==='supplement'?null:index(e=>e.via.includes(t.plugin)),
      view:index(e=>e.id===t.view)})):null,
    peerEndpoint:index(e=>e.id===peer.plugin || e.id===peer.view),source:null,repair:null};
}

export function score(packets,keys) {
  assert.equal(packets.length,2); assert.equal(keys.length,2);
  const [a,b]=packets.map(p=>p.context);
  assert.equal(a.actions,b.actions);
  assert.notEqual(a.epoch,b.epoch);
  assert.notEqual(a.bundle,b.bundle);
  const rows=packets.map(({context,runs},i)=>{
    const build=config.variants[i].name, key=keys[i];
    checkObservation(context,key);
    const control=assess(build,key);
    assert.equal(runs.length,jobs.length);
    const results=runs.map((r,j)=>report(context,r,jobs[j],key.ids.records.slice(0,3),key.ids.records[3],
      i===0 && control.matched));
    const [native,additional]=runs.slice(2);
    assert.equal(native.input,additional.input);
    const sameFive=[native,additional].every(r=>r.verified && r.data);
    return {build,control,sameFive,results};
  });
  return {schemaVersion:'1.0.0',status:rows.every(r=>r.control.matched && r.sameFive &&
    r.results.every(x=>['reported','abstain'].includes(x.status)))?'completed':'inconclusive',
    scope:'P06 public component calibration only',rows,C:'unsupported',D:'unsupported',
    comparable:false,strictWinner:null,eligible:false};
}
