import assert from 'node:assert/strict';
import {join,relative,dirname} from 'node:path';
import {cpSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {read,save,inside,digest,files,ms} from '../../toolbox/lib.mjs';
import {project,prepare,runSession} from '../../toolbox/run.mjs';
import {compare,verifySession} from '../../toolbox/review.mjs';
import {checksum,text} from '../agent-blind/study.mjs';
import {change} from '../agent-blind/repair.mjs';
import {budget,question,verifyFreeze,ticket,ablation,pilot} from './lib.mjs';

function apply(base,dir,edits){
  const p=project(join(base,'private/old.json')),old=p.app.root,app=join(dir,'app');
  const list=read(join(base,'sources.json')),pub=join(base,'public');
  assert.equal(checksum(files(pub).map(f=>[f,digest(join(pub,f))])),list.sha);
  const updates=new Map();
  for(const e of edits){
    assert(list.files.includes(e.file)&&!/^demo\./.test(e.file),'Not editable');
    updates.set(e.file,change(updates.get(e.file)??text(inside(old,e.file)),e));
  }
  cpSync(old,app,{recursive:true,errorOnExist:true,force:false});
  for(const [name,code] of updates)writeFileSync(inside(app,name),code);
  for(const k of ['entry','style','html'])if(p.app[k])p.app[k]=inside(app,relative(old,p.app[k]));
  p.app.root=app;
  return p;
}
async function assess(base,before,alias,{id,sha},initial=false){
  const dir=join(base,pilot?'pilot':'','assess',alias),out=join(dir,'score.json');
  if(existsSync(out))return;
  mkdirSync(dir);
  const file=join(ticket(id),initial?'initial.json':'answer.json');
  assert.equal(digest(file),sha);
  const {within,answer}=read(file),score={alias,sha};
  try{
    if(!within){score.status='over-budget';return;}
    if(!answer.edits.length){score.status='abstained';return;}
    score.status='invalid-edit';
    const start=performance.now(),p=apply(base,dir,answer.edits);
    score.status='build-failed';
    const compiled=await prepare(p,false);
    score.buildMs=ms(start);
    score.status='run-failed';
    const {dir:session,report}=await runSession(compiled,'baseline',dir,budget.chrome);
    score.session=relative(dir,session);
    score.receipt=digest(join(session,'session.json'));
    score.ms=report.elapsedMs;
    const r=verifySession(session);
    const {after,reasons}=compare(before,r);
    Object.assign(score,{script:r.project.scriptHash,peer:after.peerAlive,reopen:r.reopen,retained:after.retained,reasons,
      status:reasons.length===0?'released':reasons.length===1&&reasons[0]==='release-not-confirmed'?'retained':'unverified'});
  }catch(e){score.error=String(e.message).slice(0,300);}
  finally{
    save(out,score);
    console.log(alias,score.status,score.retained,score.ms);
  }
}

verifyFreeze();
for(const q of process.argv.slice(2)){
  const base=question(q),index=read(join(base,pilot?'pilot':'','grade/index.json')),control=read(join(base,'admission.json'));
  const f=join(base,'private',control.old.file);
  assert.equal(digest(f),control.old.sha);
  const before=verifySession(dirname(f));
  mkdirSync(join(base,'assess'),{recursive:true});
  for(const [alias,meta] of Object.entries(index)){
    if(ablation&&!pilot)await assess(base,before,meta.initial.alias,{id:meta.id,sha:meta.initial.sha},true);
    await assess(base,before,alias,meta);
  }
}
