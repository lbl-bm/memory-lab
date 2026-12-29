import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {root,read} from '../../toolbox/lib.mjs';
import {frozenVersion} from '../operation-identity/freeze.mjs';
export {operation,ownership,joint,ablation,refutation,pilot,budget,frozen,verifyFreeze} from '../holdout-225/lib.mjs';

export const here=import.meta.dirname;
export const base=join(root,'runs/rivals');
export const isCalibration=()=>false;
export function ticket(id){
  assert.match(id,/^[a-f0-9]{12}$/);
  return join(base,'desks',id);
}
export function question(q){
  assert.match(q,/^R[1-9]\d*$/);
  const dir=join(base,q),file=join(dir,'admission.json');
  if(existsSync(file))assert.deepEqual(read(file).version,frozenVersion());
  return dir;
}
export const fixtureKey=q=>join(here,'fixtures',q,'private/key.json');
