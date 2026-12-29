import assert from 'node:assert/strict';
import {join} from 'node:path';
import {project,prepare,runSession} from '../../../../toolbox/run.mjs';
import {verifySession,compare} from '../../../../toolbox/review.mjs';
import {directory,read,digest,save} from '../../../../toolbox/lib.mjs';

const root=import.meta.dirname;
const dir=directory(join(root,'preflight'),'pair-');
const budget=read(join(root,'../../../../experiments/ablation/budget.json'));
const rows={},receipts={};
console.log(dir);
for(const side of ['old','fixed']){
  const app=await prepare(project(join(root,side+'.json')),false);
  const ui=app.scenario,observations=[];
  app.scenario={...ui,async back(page,n){
    await ui.back(page,n);
    const detail=await page.evaluate(i=>{
      const services=globalThis.lab.services();
      const active=globalThis.__proofCheck.active.deref();
      const row=services.get('archive').rows.get('local-'+i);
      const topics=services.get('transport').topics;
      const official=[...topics.get('Q'+(300+i)).members.values()];
      const provisional=topics.get('local-'+i).members;
      return {generation:i,official:official.length,provisional:provisional.size,
        editor:official.some(cursor=>!!active&&cursor.target===active),
        row:official.some(cursor=>cursor.target===row)};
    },n+1);
    observations.push(detail);
  }};
  const {dir:session,report:r}=await runSession(app,'baseline',dir,budget.chrome);
  console.log(side,r.status,r.stage,r.error,r.facts?.map(f=>f.alive),observations);
  rows[side]=verifySession(session);
  assert.equal(observations.length,5);
  for(const {official,provisional,editor,row} of observations){
    assert.deepEqual([official,provisional,editor,row],side==='old'?[2,0,true,true]:[1,0,false,true]);
  }
  receipts[side]={sha256:digest(join(session,'session.json')),script:app.details.scriptHash,
    ms:r.elapsedMs,observations};
}
const result=compare(rows.old,rows.fixed);
save(join(dir,'comparison.json'),{receipts,...result});
assert.deepEqual(result.reasons,[]);
assert.equal(result.before.retained,3);
assert.equal(result.after.retained,0);
console.log(result.status);
