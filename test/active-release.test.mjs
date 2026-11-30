import test from 'node:test';
import assert from 'node:assert/strict';
import {activeDelivery,checkDelivery} from '../src/active-release.mjs';

function input(){
 const scope='#queue',operation={selector:'#take',region:'#panel',scope};
 const recipe={channel:'download',owner:scope,selector:operation.selector,region:operation.region,primary:'first',peer:'second',
  payloads:['alpha','beta'],tags:['one','two','three','four','five']};
 const phases=[['baseline',0],['ready',0],['back',1],['back',2],['back',3],['followup',3]];
 const common=['seed','observe baseline','mount','observe ready','close','observe back1','observe back2','observe back3','observe followup'];
 function arm(ref){
  const epoch='epoch-'+Number(ref),run='same-pair',stages=phases.map(([phase,cycle],i)=>({phase,cycle,digest:epoch+'-'+i})),keys=['first-delivery.txt',...recipe.tags.map(t=>'second-'+t+'.txt')];
  const obs=stages.map((s,i)=>({index:i,phase:s.phase,cycle:s.cycle,stageDigest:s.digest,primaryKey:keys[0],primary:ref&&i>=2?[{key:keys[0],body:'alpha|delivery'}]:[],
   peerKey:keys[i]&&i?keys[i]:null,peer:i?[{key:keys[i],body:'beta|'+recipe.tags[i-1]}]:[]}));
  const commands=[...common];if(ref)commands.splice(4,0,'invoke #take');
  return {l:{run,stages},p:{epochId:epoch,build:'build',route:'local',common,delivery19:{version:1,run,epoch,build:'build',route:'local',recipe:structuredClone(recipe),
    source:'completed-download-stream',commands,stages:obs,reopened:{kind:'completed-download-ledger',keys,rows:[obs[5].primary,...obs.slice(1).map(s=>s.peer)]}}}};
 }
 const ctx={scope,operation,a:arm(false),b:arm(true)};
 const proof={status:'compared',actionAttribution:{uniqueChangedTransition:0,separateSiblingTransition:1},
  transitions:[{scope,usualReceiver:41,usualHandler:51,usualStageEdges:[],referenceCounts:[0,0,0,0],actionEvidence:{outcome:'attributed',requiresReview:true}},
   {scope,usualReceiver:43,actionEvidence:{outcome:'unaffected-current-member',requiresReview:false}}],
  decisions:[{usualReceiver:41,selected:true,status:'scoped-path-contrast',actionEvidence:{outcome:'attributed',requiresReview:true}}]};
 return {ctx,proof,meter:{add(){}}};
}
test('a completed scoped delivery joins only the selected qualified receiver',()=>{
 const {ctx,proof,meter}=input(),result=activeDelivery(ctx,proof,meter);
 assert.equal(result.status,'attributed');assert.equal(result.anomalyAssessment,'unknown');assert.deepEqual(result.leads.map(x=>x.usualReceiver),[41]);
 assert.equal(result.review.length,3);assert.equal(result.leads[0].peerReceiver,43);
 proof.decisions[0].selected=false;proof.decisions[0].status='unknown';proof.decisions[0].reason='outside-r4-selection';
 const excluded=activeDelivery(ctx,proof,meter);assert.equal(excluded.reason,'outside-r4-selection');assert.equal(excluded.review.length,3);assert.deepEqual(excluded.leads,[]);
});
test('ambiguous local changes and unrelated public responses remain visible',()=>{
 const {ctx,proof,meter}=input();proof.actionAttribution.separateSiblingTransition=null;
 assert.equal(activeDelivery(ctx,proof,meter).reason,'ambiguous-original-or-sibling-path');
 ctx.b.p.delivery19.stages[2].peer[0].body='other';
 assert.throws(()=>checkDelivery(ctx,meter),/sibling-destination-content-changed/);
 assert.equal(activeDelivery(ctx,proof,meter).review.length,3);
});
test('retains a pair audit item for unusable evidence',()=>{
 const {ctx,meter}=input();ctx.failure='unverified-owner';const result=activeDelivery(ctx,{status:'unknown',transitions:[],decisions:[]},meter);
 assert.equal(result.reason,'unverified-owner');assert.equal(result.review[0].requiresReview,true);
});
