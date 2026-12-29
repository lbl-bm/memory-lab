import assert from 'node:assert/strict';

const [cmd]=process.argv.splice(2,1);
process.env.MEMORY_LAB_STUDY='refutation';
const pilot=cmd.startsWith('pilot-');
process.env.MEMORY_LAB_PILOT=pilot?'1':'0';
const action=pilot?cmd.slice(6):cmd;
if(pilot)assert(['stage','blind','assess','classify'].includes(action));
if(action==='freeze'){
  (await import('../operation-identity/freeze.mjs')).freeze();
}else if(action==='audit'){
  await import('../operation-identity/audit.mjs');
}else if(action==='classify'&&pilot){
  await import('./classify.mjs');
}else{
  const review=['packets','regrade'].includes(action);
  assert(review||['stage','controls','desk','blind','assess','export'].includes(action));
  await import('../'+(review?'evidence-next':'holdout-225')+'/'+action+'.mjs');
}
