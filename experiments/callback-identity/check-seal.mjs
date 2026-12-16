import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const seal = JSON.parse(readFileSync(new URL('freeze.json',import.meta.url)));
const root = resolve(import.meta.dirname, '../..');
for (const [path,digest] of Object.entries(seal.files)) {
  const contents = readFileSync(resolve(root,path),'utf8').replaceAll('\r\n','\n');
  assert.equal(createHash('sha256').update(contents).digest('hex'),digest,path);
}
console.log('Verified frozen probe and regression inputs',seal.probe);
