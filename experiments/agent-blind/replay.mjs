import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync,existsSync } from 'node:fs';
import { join } from 'node:path';
import { root,read,save,digest,directory } from '../../toolbox/lib.mjs';
import { project } from '../../toolbox/run.mjs';
import { compare } from '../../toolbox/review.mjs';
import { base,run } from './study.mjs';

const flags=process.argv.slice(2);
assert(flags.length===0||flags.length===1&&flags[0]==='--fetch');
const out=directory(join(root,'runs'),'agent-calibration-');
const prior=read(join(import.meta.dirname,'results.json'));
console.log(out);
const results=[];
for(const {q,judging} of prior.questions) {
  const work=join(out,q);
  if (flags.includes('--fetch')) {
    cpSync(join(import.meta.dirname,'fixtures',q),work,{recursive:true});
    execFileSync(process.execPath,[join(work,'private/prepare.mjs')],{stdio:'inherit',windowsHide:true});
  } else {
    // Read the existing application trees only. A local replay never fetches.
    const src=join(base,q);
    const inputs=read(join(base,'admit',q+'.json'));
    assert.equal(inputs.sha,prior.questions.find(item=>item.q===q).seal);
    for (const file of ['public','private/old.json','private/fixed.json','private/judge.mjs',
      'private/key.json','private/selection.json',q==='Q1'?'private/fixed-app':'private/fixed']) {
      assert(existsSync(join(src,file)),'Missing local fixture. Use --fetch on a new machine.');
      cpSync(join(src,file),join(work,file),{recursive:true});
    }
  }
  const priv=join(work,'private');
  assert.deepEqual(['key.json','selection.json','old.json','fixed.json','judge.mjs'].map(f=>digest(join(priv,f))),judging);
  const reports=[];
  for (const kind of ['old','fixed']) {
    const p=project(join(priv,kind+'.json'));
    const {r}=await run(p,'baseline',work);
    const ref=prior.sessions.find(s=>s.q===q && s.kind===kind+'-1' && s.mode==='baseline');
    assert.equal(r.project.scriptHash,ref.script);
    assert.equal(r.project.scenarioHash,ref.scenario);
    reports.push(r);
  }
  const check=compare(...reports);
  assert.deepEqual(check.reasons,[]);
  results.push({q,...check});
  console.log(q,check.before.retained,check.after.retained,check.status);
}
save(join(out,'verification.json'),results);
