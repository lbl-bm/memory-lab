import assert from 'node:assert/strict';
const [command]=process.argv.splice(2,1);
const review=['packets','regrade'].includes(command);
assert(review||['stage','controls','desk','blind','assess','export'].includes(command));
process.env.MEMORY_LAB_STUDY='operation-identity';
await import('../'+(review?'evidence-next':'holdout-225')+'/'+command+'.mjs');
