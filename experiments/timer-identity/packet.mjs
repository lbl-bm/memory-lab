// Export only the sealed measuring tools. The UI host and answer key live elsewhere.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash } from '../../src/config.mjs';
import { verifyTree } from '../callback-identity/transfer/material.mjs';

const load = file => JSON.parse(readFileSync(new URL(file,import.meta.url)));
const { baseline,probe } = load('cases.json');
const { tools } = load('../callback-identity/freeze.json');
const history = load('../callback-identity/transfer/result.json');
const selection = load('../callback-identity/transfer/selection.json');
const git = (...args) => execFileSync('git',args,{windowsHide:true});
const from = (rev,path) => git('show',rev+':'+path);
const save = (dir,path,bytes) => writeFileSync(join(dir,path),bytes,{flag:'wx'});
const inputs = { 'run.mjs':history.script, 'reproduce.md':selection.neutralSha256, 'PROCEDURE.md':selection.procedureSha256 };

export function exportProbe(dir) {
  mkdirSync(join(dir,'src'));
  const pins = {};
  for (const path of tools) {
    const bytes = from(probe,path);
    pins[path] = hash(bytes);
    save(dir,path,bytes);
  }
  save(dir,'tools.json',JSON.stringify(pins,null,2)+'\n');
}

export function verifyTools(dir) {
  const pins = JSON.parse(readFileSync(join(dir,'tools.json')));
  assert.deepEqual(Object.keys(pins),tools);
  for (const path of tools) {
    assert.equal(hash(from(probe,path)),pins[path],path);
    assert.equal(hash(readFileSync(join(dir,path))),pins[path],path);
  }
  for (const [path,digest] of Object.entries(inputs)) assert.equal(hash(readFileSync(join(dir,path))),digest,path);
}

export function checkCodeMirror(cache) {
  const repo = join(cache,'inputs.git');
  assert.equal(git('-C',repo,'rev-parse',history.fixed.sha+'^1').toString().trim(),history.old.sha);
  for (const side of ['old','fixed']) {
    const {sha,tree,files} = history[side];
    assert.deepEqual(verifyTree(repo,sha,join(cache,side)),{sha,tree,files});
  }
}

if (process.argv[1] === import.meta.filename) {
  const [cache,root] = process.argv.slice(2).map(p=>resolve(p));
  checkCodeMirror(cache);
  if (root) for (const side of ['old','fixed']) {
    const dir = join(root,'cm-'+side);
    mkdirSync(dir);
    exportProbe(dir);
    for (const path of Object.keys(inputs)) save(dir,path,from(baseline,'experiments/callback-identity/transfer/'+path));
    verifyTools(dir);
  }
  console.log('Verified H02 trees, first parent and',root?'both action packets':'inputs');
}
