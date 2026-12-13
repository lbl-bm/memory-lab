import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unseal } from '../../src/experiment/io.mjs';
import { local,cases,review } from './replay.mjs';

export function verify(dir) {
  const result=review(dir,cases());
  assert.deepEqual(result,unseal(dir,'review'));
  return {status:result.status,rows:result.rows.map(r=>({id:r.id,promoted:r.promoted,
    released:r.released,unknown:r.unknown,bytes:r.bytes})),engineReruns:0,comparable:false};
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(JSON.stringify(verify(process.argv[2]??local('evidence'))));
