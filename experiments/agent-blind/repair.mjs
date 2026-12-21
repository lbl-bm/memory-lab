import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { digest, inside, portable, read, save } from '../../toolbox/lib.mjs';
import { compare, verifySession } from '../../toolbox/review.mjs';
import { project } from '../../toolbox/run.mjs';
import { base, checksum, config, old, run, seal, text, ticket, valid } from './study.mjs';

export function change(code,edit) {
  const from=edit.old.replaceAll('\r\n','\n'),to=edit.new.replaceAll('\r\n','\n');
  const at=code.indexOf(from);
  assert(from && from!==to && at>=0 && code.indexOf(from,at+1)<0,'Edit not unique or unmatched');
  return code.slice(0,at)+to+code.slice(at+from.length);
}
function fixture(q) {
  const p=project(join(base,q,'private/old.json'));
  assert.equal(p.app.root,old(q));
  const files=[p.app.entry,project(config(q)).app.entry,p.app.style,p.app.html].filter(Boolean);
  const input=seal(q);
  return {p,input,editable:input.files.filter(f=>!files.includes(inside(p.app.root,f)) && !/^demo\./.test(f))};
}
function copyFix(q,edits,parent,stamp) {
  const {p,input,editable}=fixture(q),dir=join(parent,'app');
  assert.equal(input.sha,stamp);
  const orig=p.app.root;
  const updates=new Map();
  for (const edit of edits) {
    assert(editable.includes(edit.file),'Not editable');
    const code=updates.get(edit.file)??text(inside(orig,edit.file));
    updates.set(edit.file,change(code,edit));
  }
  cpSync(orig,dir,{recursive:true,force:false,errorOnExist:true});
  for(const [file,code] of updates) writeFileSync(inside(dir,file),code);
  p.app.root=dir;
  for (const key of ['entry','style','html']) {
    if (p.app[key]) p.app[key]=inside(dir,relative(orig,p.app[key]));
  }
  p.revision='proposal-'+checksum(edits);
  return p;
}
async function evaluate(alias,{id,sha}) {
  const {q,round,input}=read(join(ticket(id),'meta.json'));
  const dir=join(base,'repairs',alias);
  if (existsSync(join(dir,'outcome.json'))) return;
  mkdirSync(dir);
  const outcome={alias,status:'not-submitted',sha};
  const file=join(ticket(id),'submission.json');
  try {
    if (!existsSync(file)) return;
    assert.equal(sha,digest(file));
    const {answer,within}=read(file);
    if (!within) {outcome.status='outside-budget';return;}
    if (!answer.edits?.length) return;
    outcome.status='invalid-edit';
    const modified=copyFix(q,answer.edits,dir,input);
    const {start,rows}=read(join(base,'admit',q+'.json'));
    const ref=rows.find(r=>r.kind==='old' && r.mode==='baseline' && r.round===round);
    const before=verifySession(join(base,'admit',start,ref.file));
    outcome.status='build-or-behavior-failed';
    const test=await run(modified,'baseline',dir);
    outcome.session=portable(relative(base,test.dir));
    outcome.receipt=digest(join(test.dir,'session.json'));
    const result=compare(before,test.r);
    outcome.after=result.after.retained;
    outcome.peer=result.after.peerAlive && result.after.peerBehavior==='checked';
    outcome.reopen=result.after.reopen==='checked';
    outcome.ms=test.r.elapsedMs;
    outcome.reasons=result.reasons;
    outcome.status=result.reasons.length?'unverified':'passed';
  } catch(e) { outcome.error=String(e).slice(0,450); }
  finally {save(join(dir,'outcome.json'),outcome);console.log(alias,outcome.status);}
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const q=valid(process.argv[2],/^Q[1-3]$/);
  const index=read(join(base,'grade/index.json'));
  mkdirSync(join(base,'repairs'),{recursive:true});
  for (const [alias,item] of Object.entries(index)) if (alias.startsWith(q+'-')) await evaluate(alias,item);
}
