import assert from 'node:assert/strict';
import { join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unseal,hash } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { pins,local,config } from './setup.mjs';
import { score } from './evaluator/score.mjs';

export function code() {
  const files=['setup.mjs','capture.mjs','collect.mjs','engines.mjs','read-meter.mjs','run.mjs',
    'evaluator/observe.mjs','evaluator/score.mjs','verify.mjs','../decision/engines.mjs',
    '../../src/experiment/tools.mjs','../../src/candidates.mjs','../../pnpm-lock.yaml'];
  return {...pins(),...Object.fromEntries(files.map(n=>[n,hash(local(n))]))};
}
export function verify(dir) {
  const record=unseal(dir,'seal'), packets=unseal(dir,'predictions'), keys=unseal(dir,'observations');
  assert.equal(hash(join(dir,'predictions.json')),record.predictions);
  assert.equal(hash(join(dir,'observations.json')),record.observations);
  assert.deepEqual(record.code,code());
  assert.equal(record.preflight,digest(packets.map(p=>[p.context,p.seal])));
  for (const [i,k] of keys.entries()){
    assert.deepEqual(packets[i].seal,k.seal);
    assert.equal(packets[i].context.actions,digest([config.workflow,k.observations.actions,hash(local('capture.mjs'))]));
  }
  const result=score(packets,keys);
  assert.deepEqual(result,unseal(dir,'review'));
  return {status:result.status,scope:result.scope,rows:result.rows.map(r=>[r.build,r.control,r.sameFive]),strictWinner:null};
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(JSON.stringify(verify(process.argv[2] ?? local('evidence'))));
