import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './helpers/incoming-oracle.mjs';
import {buildIncomingIndex} from '../src/incoming-index.mjs';
import {observeListenerReceivers} from '../src/listener-witness.mjs';
import {localMeter,decideLocal} from '../src/local-release.mjs';
const site={sha256:'a'.repeat(64),line:2,column:3},scope='#controls';
function context({once=false,rebind=false,another=false,otherOwner=false,witness=false}={}){
 const mk=(s,n,once=false)=>{const source={...site,line:n},m=JSON.stringify([s,'change',false,[site.sha256,n,3]]);
  return {scope:s,type:'change',site:source,capture:false,once,passive:false,m,k:JSON.stringify([m,once,false])};};
 const x=mk(scope,2,once),y=mk(scope,5),ready=another?[x,y]:[x];
 const rows=ready.map((v,i)=>({type:'change',site:v.site,capture:false,handlerId:10+i}));
 const first={scope,m:x.m,handler:rebind?40:10,receiver:80,suffix:[{sourceId:rebind?40:10,targetId:80,type:'internal',nameOrIndex:'bound_this'}]};
 const settled=[first,...(another?[{scope,m:y.m,handler:11,receiver:81,suffix:[{sourceId:11,targetId:81,type:'internal',nameOrIndex:'bound_this'}]}]:[]),
  ...(otherOwner?[{scope:'#other',m:'fresh site',handler:17,receiver:80,suffix:[]}]:[])];
 const phases={stages:Array.from({length:6},(_,i)=>({digest:String(i)}))};
 const publicState={pre:{side:witness?1:0,other:witness?'active':''},post:Array.from({length:4},()=>({side:witness?1:0,other:witness?'active':''}))};
 return {scope,operation:{scope},a:{p:{...publicState,scopeKeys:[scope],epochId:'one'},l:phases},b:{p:{...publicState,epochId:'two'},l:phases},
  old:[{}, {before:[{entries:rows}]}],u:[[],ready,ready,ready,ready,ready],r:[[],ready,...Array(4).fill(another?[y]:[])],
  observed:[,,...Array(4).fill(settled)]};
}
test('existing validated directory reads precisely the measured typed outgoing slice',()=>{
 const h=fixture([{id:1,name:'DOM'},{id:2,type:'closure',name:'native_bind'},{id:3,name:'App'}],[{from:2,to:3,type:'internal',name:'bound_this'}]);
 h.nodes[0]=h.snapshot.meta.node_types[0].push('native')-1;const roots=[{rootId:1,backendNodeId:7,entries:[{type:'change',capture:false,handlerId:2}]}];
 const old=observeListenerReceivers(h,roots,new Set([3])),meter=localMeter(),idx=buildIncomingIndex(h),r=observeListenerReceivers(h,roots,new Set([3]),meter,idx);
 assert.deepEqual(r,old);assert.equal(r.witnesses.size,1);assert.ok(meter.work.indexProbes>0);assert.equal(meter.work.slotEdges,1);
 h.edges[0]=h.snapshot.meta.edge_types[0].indexOf('weak');assert.equal(observeListenerReceivers(h,roots,new Set([3]),localMeter(),buildIncomingIndex(h)).witnesses.size,0);
});
test('sampled membership contrast preserves actual phases and makes no reference receiver or continuity claim',()=>{
 const r=decideLocal(context(),localMeter());assert.equal(r.decisions[0].status,'scoped-path-contrast');
 assert.equal(r.decisions[0].referenceReceiver,null);assert.equal(r.transitions[0].registrationContinuity,'unknown');
 assert.deepEqual(r.transitions[0].usualStageEdges.map(x=>x.phase),[['back',1],['back',2],['back',3],['followup',3]]);
});
test('once, rebinding, a second scoped consumer and an owner reached after ready receive no promotion',()=>{
 for(const [opts,reason] of [[{once:true},'once-registration-continuity-unobservable'],[{rebind:true},'usual-callback-rebound'],
  [{another:true},'another-scoped-consumer-persists'],[{otherOwner:true},'another-observed-owner-live']]){
  const d=decideLocal(context(opts),localMeter()).decisions.find(v=>v.usualReceiver===80);assert.equal(d.reason,reason);assert.equal(d.status,'unknown');
 }
});
test('one stable, distinct sibling requires matching public work as well as a selective release',()=>{
 const r=decideLocal(context({another:true,witness:true}),localMeter());
 assert.deepEqual(r.decisions.map(d=>[d.status,d.actionEvidence.requiresReview]),[['scoped-path-contrast',true],['unknown',false]]);
 assert.deepEqual(r.transitions.map(t=>t.actionEvidence.outcome),['attributed','unaffected-current-member']);
 const uncertain=decideLocal(context({another:true}),localMeter());
 assert.ok(uncertain.transitions.every(t=>t.actionEvidence.requiresReview));
});
test('absence on both arms closes only the local membership question; unbound live paths stay in review',()=>{
 const released=context();released.u.splice(2,4,[],[],[],[]);released.observed=[,,[],[],[],[]];
 let r=decideLocal(released,localMeter());assert.equal(r.transitions[0].actionEvidence.outcome,'locally-released');
 const opaque=context();opaque.observed=opaque.observed.map(s=>s.map(x=>({...x,receiver:null,suffix:null})));
 r=decideLocal(opaque,localMeter());assert.equal(r.transitions[0].actionEvidence.outcome,'unknown');assert.equal(r.transitions[0].actionEvidence.requiresReview,true);
});
test('an over-budget collection is retained as a denied measurement',()=>{
 const meter=localMeter();assert.throws(()=>meter.add('nativePreflightRows',200001),/local-graph-budget/);
 assert.equal(meter.work.denied.requested,200001);assert.equal(meter.work.denied.observedAtCollection,true);
});
