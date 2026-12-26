import assert from 'node:assert/strict';
const [command]=process.argv.splice(2,1);
process.env.MEMORY_LAB_STUDY='ownership';
if(command==='freeze'){
  (await import('../operation-identity/freeze.mjs')).freeze();
}else if(command==='audit'){
  await import('../operation-identity/audit.mjs');
}else{
  const review=['packets','regrade'].includes(command);
  assert(review||['stage','controls','desk','blind','assess','export'].includes(command));
  await import('../'+(review?'evidence-next':'holdout-225')+'/'+command+'.mjs');
}
