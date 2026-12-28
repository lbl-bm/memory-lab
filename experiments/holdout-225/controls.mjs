import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {files,read,digest,save,directory} from '../../toolbox/lib.mjs';
import {verifySession,compare} from '../../toolbox/review.mjs';
import {project,prepare,runSession} from '../../toolbox/run.mjs';
import {question,verifyFreeze,budget,operation,fixtureKey,isCalibration,ablation} from './lib.mjs';
import {candidate,frozenVersion} from '../operation-identity/freeze.mjs';

verifyFreeze();
for(const q of process.argv.slice(2)){
  const base=question(q),priv=join(base,'private');
  const data={q,key:digest(join(priv,'key.json'))},runs={};
  assert.equal(data.key,digest(fixtureKey(q)));
  assert(!existsSync(join(base,'admission.json')),'Controls already recorded');
  const regression=operation&&isCalibration(q);
  if(operation)data.version=regression?candidate():frozenVersion();
  const candidates=regression?[]:files(priv).filter(f=>f.endsWith('/session.json')&&!f.startsWith('fixed-app/'));
  const fresh=!candidates.length;
  const key=read(join(priv,'key.json'));
  if(ablation){
    assert.equal(key.selection,digest(join(priv,'selection.json')));
    data.negative=key.negative===true;
  }
  const official=key.admission?.receipts??key.preflight;
  for(const side of ['old','fixed']){
    const p=await prepare(project(join(priv,side+'.json')),false);
    if(fresh){
      const dir=directory(join(priv,'controls'),side+'-');
      const {dir:session}=await runSession(p,'baseline',dir,budget.chrome);
      candidates.push(session.slice(priv.length+1).replaceAll('\\','/')+'/session.json');
    }
    for(const file of candidates){
      const f=join(priv,file),s=read(f);
      if(!fresh&&digest(f)!==official[side].sha256)continue;
      if(s.status!=='completed'||s.mode!=='baseline'||s.project?.scenarioHash!==p.details.scenarioHash||
          s.project.scriptHash!==p.details.scriptHash || s.project.inputHash!==p.details.inputHash) continue;
      const r=verifySession(dirname(f));
      assert.equal(r.chrome,budget.chrome);
      runs[side]=r;
      data[side]={file,sha:digest(f),script:r.project.scriptHash,ms:r.elapsedMs};
      break;
    }
    assert(runs[side],side);
  }
  data.comparison=data.negative?compare(runs.fixed,runs.old):compare(runs.old,runs.fixed);
  assert.deepEqual(data.comparison.reasons,[]);
  save(join(base,'admission.json'),data);
  console.log(q,'official',data.comparison.before.retained,data.comparison.after.retained);
}
