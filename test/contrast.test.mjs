import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePredictions} from '../tools/contrast.mjs';
import {validate,forecast} from '../experiments/rivals/review.mjs';

const plan={claims:['the controller owns the retired value','the shared list owns it independently'],
  test:'Does the controller survive?',predictions:['yes','either']};
test('only a discriminating observation can reject a single alternative',()=>{
  assert.deepEqual(comparePredictions(plan,'yes').rejected,[]);
  assert.deepEqual(comparePredictions(plan,'no').rejected,[1]);
  assert.deepEqual(comparePredictions({...plan,predictions:['no','yes']},'no').rejected,[2]);
  assert.equal(comparePredictions(plan).status,'unmeasured');
  assert.deepEqual(comparePredictions(plan).unresolved,[1,2]);
  assert.equal(JSON.parse(forecast({...plan,predictions:['no','no']})).distinguishes,false);
  assert.equal(comparePredictions({...plan,predictions:['no','no']},'yes').status,'neither-explains');
  assert.throws(()=>comparePredictions({...plan,claims:['x','x']}));
  assert.throws(()=>comparePredictions(plan,'missing'));
});
test('sealed plan precedes all checks and fits the same UTF-8 submission allowance',()=>{
  const send=(rows,op,a,limit=12288,locked=true)=>validate(rows,locked,op,a,JSON.stringify(a),120,limit);
  assert.match(send([],'contrast',plan,12288,false),/Lock first/);
  assert.match(send([],'trace',{}),/before/);
  assert.match(send([],'contrast',{}),/claims/);
  assert.equal(send([],'contrast',plan),undefined);
  const rows=[{op:'contrast',input:Buffer.byteLength(JSON.stringify(plan))}];
  assert.match(send(rows,'contrast',plan),/already/);
  const answer={observed:'unknown',note:'未取得证据'};
  const limit=120+rows[0].input+Buffer.byteLength(JSON.stringify(answer));
  assert.match(send(rows,'submit',answer,limit-1),/limit/);
  assert.equal(send(rows,'submit',answer,limit),undefined);
  assert.match(send(rows,'submit',{}),/observed/);
});
