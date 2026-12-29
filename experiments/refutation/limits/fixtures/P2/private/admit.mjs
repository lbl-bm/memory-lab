import assert from 'node:assert/strict';
import {join} from 'node:path';
import {project,prepare,runSession,policy} from '../../../../toolbox/run.mjs';
import {verifySession,compare,summary} from '../../../../toolbox/review.mjs';
import {directory,read,digest,save} from '../../../../toolbox/lib.mjs';
import {planPaths,inspectPaths,reconcile} from '../../../../experiments/holder-v2/paths.mjs';
import {runLocal} from '../../../../experiments/holdout-225/run.mjs';

const here=import.meta.dirname;
const budget=read(join(here,'../../../../experiments/refutation/budget.json'));
const root=directory(join(here,'preflight'),'matrix-');
const rows={},preflight={};
const spec={
  opened:['workspaces','@values','report'],where:{kind:'trial'},
  peer:['workspaces','@values','report'],peerWhere:{kind:'resident'},
  paths:[
    ['directory','bands','@get:depot.period','@values','sheet'],
    ['comparisons','entries','@values','style','@base','handler'],
    ['commands','panels','@values'],
    ['pool','inUse','@keys'],
    ['comparisons','entries','@values','style','handler'],
    ['comparisons','jobs','@values','sheet'],
    ['workspaces','@values','report']
  ]
};
const counts=checks=>checks.map(({problem,states})=>{
  assert.equal(problem,null);
  return states.filter(s=>s.status==='identity-match'&&s.role==='retired').length;
});
const expected={old:[3,3],directory:[0,3],archive:[3,0],fixed:[0,0]};
console.log(root);
for(const [side,pair] of Object.entries(expected)){
  const p=await prepare(project(join(here,side+'.json')),false);
  const scenario=p.scenario;
  let observed;
  p.scenario={...scenario,action:async(page,n)=>{
    if(n===policy.cycles+1){
      const claims=planPaths(spec.paths);
      const anchors=await page.evaluateHandle(()=>Object.fromEntries(globalThis.lab.services()));
      try{
        observed=await page.evaluate(inspectPaths,{anchors,claims});
      }finally{await anchors.dispose();}
    }
    return scenario.action(page,n);
  }};
  const {dir,report:r}=await runSession(p,'baseline',root,budget.chrome);
  console.log(side,r.status,r.stage,r.pageErrors,r.consoleErrors,r.error,dir);
  rows[side]=verifySession(dir);
  const checks=reconcile(observed,r.facts);
  const totals=counts(checks);
  console.log(side,summary(r).retained,totals);
  assert.deepEqual(totals,[...pair,0,0,0,0,0]);
  assert.equal(summary(r).retained,Math.max(...pair));
  assert.deepEqual(checks.map(c=>c.states.at(-1).status==='identity-match'),
    [true,false,true,true,false,false,true]);
  preflight[side]={
    sha256:digest(join(dir,'session.json')),script:r.project.scriptHash,ms:r.elapsedMs,
    retired:r.facts.filter(f=>f.role==='retired').map(f=>f.alive),
    retained:summary(r).retained,peer:r.peer,reopen:r.reopen,sandbox:r.sandbox,
    identityMatches:{directory:totals[0],archive:totals[1],otherPaths:totals.slice(2)}
  };
  save(join(root,side+'-checks.json'),checks);
}
for(const side of ['old','directory','archive'])assert.deepEqual(compare(rows[side],rows.fixed).reasons,[]);
for(const field of ['profile','isolate'])assert.equal(new Set(Object.values(rows).map(r=>r[field])).size,4);
for(const field of ['inputHash','scriptHash'])assert.equal(new Set(Object.values(rows).map(r=>r.project[field])).size,4);
const checkDir=directory(root,'check-');
const {receipt}=await runLocal({config:join(here,'../public/project.json'),kind:'check',parent:checkDir,spec,chrome:budget.chrome});
assert(receipt.ok&&receipt.strict,receipt.reason);
assert.deepEqual(counts(receipt.checks),[3,3,0,0,0,0,0]);
assert.deepEqual(receipt.operation.map(x=>[x.before,x.newInScope,x.after,x.exit]),
  Array.from({length:4},()=>[1,1,1,'left-scope']));
const proof={spec,receipt:digest(join(checkDir,'outcome.json')),session:receipt.sha,operation:receipt.operation,
  retainedMatches:counts(receipt.checks),peerMatches:receipt.checks.map(c=>c.states.at(-1).status==='identity-match')};
save(join(root,'comparison.json'),{selection:digest(join(here,'selection.json')),chrome:budget.chrome,preflight,proof});
console.log('Verified',join(root,'comparison.json'));
