import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {root,refs,save} from './eval-tools.mjs';
const out=resolve(process.argv[2]);await mkdir(out);
assert.equal(spawnSync('git',['diff','--exit-code',refs.r13,'--','src','test','scripts','package.json'],{cwd:root}).status,0);
const ls=spawnSync('git',['ls-tree','-rz','--name-only',refs.r13,'--','test'],{cwd:root,encoding:'utf8'});
const tests=ls.stdout.split('\0').filter(p=>p.endsWith('.test.mjs'));
const run=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...tests],{cwd:root,encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:32*1024**2});
const tap=run.stdout+'\n'+run.stderr;await writeFile(join(out,'r13.tap'),tap,{flag:'wx'});
const count=k=>Number(tap.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1]??NaN);
const q={r13:{ref:refs.r13,testFiles:tests.length,tests:count('tests'),pass:count('pass'),fail:count('fail'),skipped:count('skipped'),exit:run.status,
 failures:tap.split(/\r?\n/).filter(l=>l.startsWith('not ok ')),source:'Frozen source, tests and scripts verified with git diff; isolated worktree uses locally locked dependencies.'}};
await save(join(out,'results.json'),q);console.log(JSON.stringify(q));