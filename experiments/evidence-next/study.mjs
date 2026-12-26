import assert from 'node:assert/strict';
const [command]=process.argv.splice(2,1);
assert(['stage','controls','desk','blind','assess','export'].includes(command));
process.env.MEMORY_LAB_STUDY='evidence-next';
await import('../holdout-225/'+command+'.mjs');
