import assert from 'node:assert/strict';
import { join } from 'node:path';
import { verifyApp } from '../probe-evidence/evaluator/verify.mjs';

const cache = process.argv[2];
const old = verifyApp(cache, join(cache, 'sealed-old'), 'before');
const fixed = verifyApp(cache, join(cache, 'sealed-fixed'), 'fixed');
assert.equal(old.modules, fixed.modules);
console.log('H01 Git inputs verified', old.matched, fixed.matched, old.modules);
