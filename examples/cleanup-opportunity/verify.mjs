import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const [first,second,reportDir,out,dataParent='runs']=process.argv.slice(2);
if(!out)throw Error('Usage: verify.mjs FRESH_RESULT FRESH_REPLAY SUMMARY NEW_JSON');
const load=async (dir,f='results.json')=>JSON.parse(await readFile(join(dir,f),'utf8'));
const [a,b,summary,guards,cost]=await Promise.all([load(first),load(second),load(reportDir),load(reportDir,'guards.json'),load(reportDir,'observer-cost.json')]);
assert.deepEqual(a.refs,b.refs);assert.deepEqual(a.refs,summary.refs);
const checks=[];
for(const [i,s] of a.sets.entries()){
  const r=b.sets[i];assert.equal(s.manifestSha256,r.manifestSha256);
  const ordered=[];
  for(const [j,x] of s.rows.entries()){
    const y=r.rows[j];assert.equal(x.id,y.id);assert.equal(x.status,'paired');assert.equal(y.status,'paired');
    for(const w of ['r4','r6','r7']){
      const {ms:xa,...left}=x[w],{ms:yb,...right}=y[w];
      assert.deepEqual(left,right,s.name+' '+x.id+' '+w);
      ordered.push([x.id,w,left.orderedHash,left.selectionHash,left.targets.map(t=>[t.rank,t.tie,t.matchedRegistrations])]);
    }
  }
  checks.push({set:s.name,cases:s.rows.length,manifest:s.manifestSha256,rankingAndRegistrationSha256:createHash('sha256').update(JSON.stringify(ordered)).digest('hex')});
}
const rows=summary.sets.flatMap(s=>s.rows);
assert.equal(rows.length,116);assert.ok(rows.every(r=>r.sameSelection && ['r4','r6','r7'].every(w=>r[w].anomaly==='unknown')));
assert.equal(guards.registrationControls.length,8);assert.ok(guards.registrationControls.every(x=>x.exact));
assert.equal(guards.defaults.length,18);assert.equal(guards.invalid.length,12);
assert.ok(cost.sets.every(s=>s.summary.survivalEqual===10&&s.summary.behaviorAndMembershipEqual===10));
assert.equal(summary.inputs.historical,88);assert.equal(summary.inputs.new,28);
let independentCaptures=0;
for(const row of a.sets[0].rows){
  const ids=[];
  for(const rep of ['primary','repeat']){
    const series=await load(join(dataParent,'r7-'+rep,row.id),'series.json');
    ids.push({epoch:series.identity.epochId,...series.identity.session});
  }
  for(const key of ['epoch','browserPid','isolateId','targetId','loaderId'])assert.notEqual(ids[0][key],ids[1][key],row.id+' '+key);
  independentCaptures++;
}
const result={checks,independentCasePairs:independentCaptures,allInputCaseCaptures:rows.length,newCaseCapturesReplayed:checks.reduce((n,c)=>n+c.cases,0),
  historicalR4OrderPreserved:summary.gates.originalByteR4Order,scoredR6Losses:summary.lostR6Targets.length,
  conditionalGate:summary.conditionalGate,unrestrictedGate:summary.conditionalGate&&summary.retainsAllR6,decision:summary.decision};
await writeFile(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result));
