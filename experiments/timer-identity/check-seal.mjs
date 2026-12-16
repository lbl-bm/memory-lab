import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash } from '../../src/config.mjs';

const load = name => JSON.parse(readFileSync(new URL(name,import.meta.url)));
const seal = load('freeze.json'), result=load('results.json');
assert.equal(seal.probe,result.revision);
assert.equal(result.status,'verified');
assert.deepEqual(result.hits,{VS02:3,H01:3,H02:3});
assert.ok(result.finished<seal.sealedUTC);
assert.deepEqual(seal.tools,load('../callback-identity/freeze.json').tools);
for (const [path,expected] of Object.entries(seal.files)) {
  const original = readFileSync(resolve(import.meta.dirname,'../..',path),'utf8').replaceAll('\r\n','\n');
  assert.equal(hash(original),expected,path);
}
console.log('Frozen tools and protocol verified',seal.probe);
