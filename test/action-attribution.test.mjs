import test from 'node:test';
import assert from 'node:assert/strict';
import {decideLocal, renderActionReview} from '../experiments/action-attribution/review.mjs';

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
 const operation={scope,selector:'#dismiss',region:'panel'};
 const sibling={side:witness?1:0,other:witness?'active':''};
 const common={build:'demo',route:'home',scopeKeys:[scope],common:['open','edit','close'],scriptDigests:[site.sha256],
  pre:{...sibling,value:'sample',main:1,attachment:'1',closed:''},
  post:Array.from({length:4},()=>({...sibling,main:0,closed:'settled'}))};
 const action={...operation,completion:'done',remaining:'0'};
 const a={profile:'fixture',p:{...common,epochId:'one',beforeClose:'1',action:null},l:phases};
 const b={profile:'fixture',p:{...common,epochId:'two',beforeClose:'0',action},l:phases};
 return {scope,operation,a,b,
  old:[{}, {before:[{entries:rows}]}],u:[[],ready,ready,ready,ready,ready],r:[[],ready,...Array(4).fill(another?[y]:[])],
  observed:[,,...Array(4).fill(settled)]};
}

test('sampled membership contrast preserves actual phases and makes no reference receiver or continuity claim',()=>{
 const r=decideLocal(context());assert.equal(r.decisions[0].status,'scoped-path-contrast');
 assert.equal(r.decisions[0].referenceReceiver,null);assert.equal(r.transitions[0].registrationContinuity,'unknown');
 assert.deepEqual(r.transitions[0].usualStageEdges.map(x=>x.phase),[['back',1],['back',2],['back',3],['followup',3]]);
});
test('once, rebinding, a second scoped consumer and an owner reached after ready receive no promotion',()=>{
 for(const [opts,reason] of [[{once:true},'once-registration-continuity-unobservable'],[{rebind:true},'usual-callback-rebound'],
  [{another:true},'another-scoped-consumer-persists'],[{otherOwner:true},'another-observed-owner-live']]){
  const d=decideLocal(context(opts)).decisions.find(v=>v.usualReceiver===80);assert.equal(d.reason,reason);assert.equal(d.status,'unknown');
 }
});
test('one stable, distinct sibling requires matching public work as well as a selective release',()=>{
 const r=decideLocal(context({another:true,witness:true}));
 assert.deepEqual(r.decisions.map(d=>[d.status,d.actionEvidence.requiresReview]),[['scoped-path-contrast',true],['unknown',false]]);
 assert.deepEqual(r.transitions.map(t=>t.actionEvidence.outcome),['attributed','unaffected-current-member']);
 const uncertain=decideLocal(context({another:true}));
 assert.ok(uncertain.transitions.every(t=>t.actionEvidence.requiresReview));
});
test('absence on both arms closes only the local membership question; unbound live paths stay in review',()=>{
 const released=context();released.u.splice(2,4,[],[],[],[]);released.observed=[,,[],[],[],[]];
 let r=decideLocal(released);assert.equal(r.transitions[0].actionEvidence.outcome,'locally-released');
 const opaque=context();opaque.observed=opaque.observed.map(s=>s.map(x=>({...x,receiver:null,suffix:null})));
 r=decideLocal(opaque);assert.equal(r.transitions[0].actionEvidence.outcome,'unknown');assert.equal(r.transitions[0].actionEvidence.requiresReview,true);
});

test('a missing action, incomplete observations or incomparable arms keep the pair in review',()=>{
 for(const change of [
  c=>{c.b.p.action=null;}, c=>{c.b.p.epochId=c.a.p.epochId;}, c=>{c.b.p.build='other';},
  c=>{c.b.p.action.remaining='1';}, c=>{c.r.pop();}, c=>{c.observed.pop();},
  c=>{delete c.observed[4];}, c=>{delete c.a.l.stages[3];},
  c=>{c.r[1]=[];}, c=>{c.b.p.post=[];}, c=>{c.failure='unverified-source';}
 ]){
  const c=context();
  change(c);
  const result=decideLocal(c);
  assert.equal(result.status,'unknown');
  assert.deepEqual(result.decisions,[]);
  assert.match(renderActionReview(result),/unknown \| required/);
 }
 const result=decideLocal(context({another:true,witness:true}));
 const display=renderActionReview(result);
 assert.match(display,/attributed \| required/);
 assert.match(display,/unaffected-current-member \| audited/);
 assert.equal(result.actionAttribution.certificate.objectLifetime,'unknown');
});

test('empty or disconnected receiver paths cannot establish an action contrast',()=>{
 for(const modify of [
  row=>{row.suffix=[];}, row=>{row.suffix[0].targetId=81;},
  row=>{row.suffix[0].sourceId=17;}, row=>{row.suffix[0].type='weak';}
 ]){
  const c=context();
  modify(c.observed[2][0]);
  const r=decideLocal(c);
  assert.equal(r.decisions[0].status,'unknown');
  assert.equal(r.decisions[0].actionEvidence.requiresReview,true);
 }
});

test('a captured receiver needs the same context on both sides of the join',()=>{
 const c=context(),row=c.observed[2][0];
 row.suffix=[
  {sourceId:10,targetId:40,type:'internal',nameOrIndex:'context'},
  {sourceId:40,targetId:80,type:'context',nameOrIndex:'this'}
 ];
 assert.equal(decideLocal(c).decisions[0].status,'scoped-path-contrast');
 row.suffix[1].sourceId=41;
 assert.equal(decideLocal(c).decisions[0].status,'unknown');
});
