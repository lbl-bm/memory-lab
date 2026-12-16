// Only the explicit "prepare" command can fetch. The normal batch only reads.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash } from '../../src/config.mjs';
import { cache, inputs, home } from './projects.mjs';
import { digest, files, inside } from '../../toolbox/lib.mjs';

const installed=join(cache,'deps');
const cssFile='packages/x6/src/style/raw.ts';
const limits={windowsHide:true,timeout:180000,maxBuffer:24*1024**2};
function command(cmd,args,opts={}) {
  return execFileSync(cmd,args,{...limits,encoding:'utf8',...opts}).trim();
}

export function dependencies() {
  for (const name of ['package.json','package-lock.json']) {
    assert.equal(digest(join(installed,name)),digest(join(home,'deps',name)),'Benchmark lock mismatch');
  }
  const base=join(installed,'node_modules');
  const names=files(base).filter(f=>!f.startsWith('.bin/') && f!=='.package-lock.json');
  const sha256=hash(JSON.stringify(names.map(f=>[f,digest(join(base,f))])));
  assert.equal(sha256,'e8ce482adc7f07932553bf0f3afc87cedf9e6a888d57b0b7ab48ff30685a7a8e','Benchmark dependencies differ');
  return {files:names.length,sha256};
}

function style(dir) {
  const file=resolve(dir,'packages/x6/src/index.less');
  const css=execFileSync(process.execPath,[join(installed,'node_modules/less/bin/lessc'),file],{...limits,encoding:'utf8'});
  return 'export const content = '+JSON.stringify(css)+'\n';
}

function git(repo,...args) {
  return command('git',['-C',repo,...args],{env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}});
}
function contents(repo,sha,paths) {
  const rows=git(repo,'ls-tree','-r',sha,'--',...paths).split('\n');
  return rows.map(row=>{
    const match=/^100(?:644|755) blob ([0-9a-f]{40})\t(.+)$/.exec(row);
    assert(match && !match[2].includes('\\'),'Expected a tracked source file');
    return {oid:match[1],name:match[2]};
  });
}
export function verifyInputs(input) {
  const {id,old,fixed,paths}=input;
  const repo=join(cache,id+'.git');
  assert.equal(git(repo,'rev-parse',fixed+'^1'),old,'Incorrect first parent');
  const verified=[];
  for (const sha of [old,fixed]) {
    const dir=join(cache,sha);
    const list=contents(repo,sha,paths),expected=[];
    for (const {oid,name} of list) {
      const bytes=readFileSync(inside(dir,name));
      const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
      assert.equal(actual,oid,name);
      expected.push(name);
    }
    if (id==='DAG01') {
      assert.equal(readFileSync(join(dir,cssFile),'utf8'),style(dir),'Style generation mismatch');
      expected.push(cssFile);
    }
    assert.deepEqual(files(dir),expected.sort());
    verified.push({sha,files:list.length,tree:git(repo,'rev-parse',sha+'^{tree}')});
  }
  return {id,verified};
}

function obtain(x) {
  const repo=join(cache,x.id+'.git'),origin='https://github.com/'+x.repo+'.git';
  if (!existsSync(repo)) {
    git(cache,'init','--bare','-q',repo);
    git(repo,'remote','add','origin',origin);
  }
  if (![x.old,x.fixed].every(sha=>existsSync(join(cache,sha)))) {
    assert.equal(git(repo,'remote','get-url','origin'),origin);
    git(repo,'fetch','-q','--no-tags','--depth=2','--filter=blob:none','origin',x.fixed);
    assert.equal(git(repo,'rev-parse',x.fixed+'^1'),x.old);
    const blobs=new Set([x.old,x.fixed].flatMap(sha=>contents(repo,sha,x.paths).map(r=>r.oid)));
    command('git',['-C',repo,'-c','fetch.negotiationAlgorithm=noop','fetch','-q','--no-tags',
      '--no-write-fetch-head','--no-recurse-submodules','--filter=blob:none','--stdin','origin'],
      {input:[...blobs].join('\n')+'\n',env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
  }
  for (const sha of [x.old,x.fixed]) {
    const dir=inside(cache,sha);
    if (existsSync(dir)) continue;
    mkdirSync(dir);
    git(repo,'--work-tree='+dir,'-c','core.autocrlf=false','-c','core.symlinks=false',
      'restore','--worktree','--source='+sha,'--',...x.paths);
    if (x.id==='DAG01') writeFileSync(join(dir,cssFile),style(dir),{flag:'wx'});
  }
  return verifyInputs(x);
}

export function prepareInputs(requests) {
  mkdirSync(cache,{recursive:true});
  if (!existsSync(installed)) {
    mkdirSync(installed);
    for (const name of ['package.json','package-lock.json']) {
      copyFileSync(join(home,'deps',name),join(installed,name),constants.COPYFILE_EXCL);
    }
    const win=process.platform==='win32';
    command(win?'cmd.exe':'npm',[...(win?['/d','/c','npm.cmd']:[]),'ci','--ignore-scripts','--no-fund',
      '--no-audit','--registry=https://registry.npmjs.org'],{cwd:installed,timeout:360000});
  }
  const deps=dependencies();
  const entries=inputs.filter(x=>requests.includes(x.id)).map(x=>{
    try {return obtain(x);}
    catch (err) {return {id:x.id,error:err.message.slice(0,260)};}
  });
  return {status:entries.every(r=>!r.error)?'ready':'incomplete',deps,entries};
}
