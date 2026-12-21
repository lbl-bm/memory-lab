import assert from 'node:assert/strict';
import {join} from 'node:path';
import {read,root} from '../../toolbox/lib.mjs';
export const here=import.meta.dirname;
export const budget=read(join(here,'budget.json'));
export const base=join(root,'runs/oss-three');
export const fixtures=join(root,'experiments/holder-v2/fixtures/V1');
export const local=join(root,'runs/holder-v2/V1/private');
export const key=read(join(fixtures,'private/key.json'));
export const old=join(local,key.before.slice(0,10),'src');
export const textFile=s=>s.replaceAll('\r\n','\n');
export function ticket(id) {
  assert.match(id,/^[a-f0-9]{12}$/);
  return join(base,'desks',id);
}
