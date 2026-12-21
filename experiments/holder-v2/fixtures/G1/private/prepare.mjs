import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

process.chdir(join(import.meta.dirname, '..'));
const sha = x => createHash('sha256').update(x).digest('hex');
const gitDir = 'private/upstream.git';
const run = (file,args,input) => execFileSync(file,args,{input,windowsHide:true,maxBuffer:24*1024*1024});
const git = (...args) => run('git',['-C',gitDir,...args]).toString().trim();
const repo = 'https://github.com/ag-grid/ag-grid.git';
const old = 'a4718452424f9d7e2c537c011dc604d543e00217';
const fixed = 'fedada3b57191524bd6a921b01f34dabf7deddf4';
assert.equal(JSON.parse(readFileSync('private/selection.json')).attemptOrder[0].fixed,fixed);
if (!existsSync(gitDir)) {
  run('git',['init','--bare','-q',gitDir]);
  git('remote','add','origin',repo);
  git('config','remote.origin.promisor','true');
  git('config','remote.origin.partialclonefilter','blob:none');
  git('fetch','--no-tags','--depth=2','--filter=blob:none','origin',fixed);
}
assert.equal(git('rev-list','-n1','--parents',fixed),fixed+' '+old);

function put(file,body) {
  mkdirSync(dirname(file),{recursive:true});
  if (existsSync(file)) assert(readFileSync(file).equals(Buffer.from(body)), 'Differs: '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json = o => JSON.stringify(o,null,2)+'\n';
const styles='private/styles-28.2.1.tgz';
if (!existsSync(styles)) run('curl.exe',['--fail','--location','https://registry.npmjs.org/@ag-grid-community/styles/-/styles-28.2.1.tgz','--output',styles]);
assert.equal(sha(readFileSync(styles)),'434bde69180cb50b8d66dbee1c9be55a1af52389bbc562f8cd9a279dc6f9db42');
const roots = ['core','client-side-row-model'].flatMap(name=>['src/','LICENSE.txt'].map(p=>'community-modules/'+name+'/'+p));
function entries(rev) {
  return git('ls-tree','-r',rev,...roots).split('\n').map(line=>{
    const [,id,path]=line.match(/^100644 blob ([0-9a-f]{40})\t(community-modules\/[A-Za-z0-9_./-]+)$/);
    assert(!path.includes('..'));
    return {id,path};
  }).filter(e=>!/(?:\/test-utils\/|\.(?:spec|test)\.ts$)/.test(e.path));
}
const revisions=[['old',old,'public/app','../public/app'],['fixed',fixed,'private/fixed-app','fixed-app']];
const ids = [...new Set(revisions.flatMap(([,rev])=>entries(rev).map(e=>e.id)))];
const batch = (mode,ids) => run('git',['-C',gitDir,'--no-lazy-fetch','cat-file','--batch'+mode],ids.join('\n')+'\n');
const missing = batch('-check',ids).toString().trim().split('\n').filter(l=>l.endsWith(' missing')).map(l=>l.split(' ')[0]);
if (missing.length) run('git',['-C',gitDir,'-c','fetch.negotiationAlgorithm=noop','fetch','--no-tags','--no-write-fetch-head','origin','--stdin'],missing.join('\n')+'\n');
const data=batch('',ids), blobs=new Map();
let off=0;
for (const id of ids) {
  const start=data.indexOf(10,off)+1;
  const [oid,type,length]=data.toString('utf8',off,start-1).split(' ');
  assert(oid===id && type==='blob');
  const body=data.subarray(start,start+Number(length));
  assert.equal(createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex'),id);
  blobs.set(id,body);
  off=start+body.length+1;
}
function config(file,root,scenario) {
  put(file,json({format:'memory-lab-project/1',id:'G1',root,entry:root+'/demo.js',scenario}));
}
for (const [name,rev,base,rel] of revisions) {
  const files=entries(rev);
  for (const {id,path} of files) put(join(base,path),blobs.get(id));
  assert.equal(readdirSync(join(base,'community-modules'),{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).length,files.length);
  put('private/'+name+'.manifest.json',json(files.map(e=>({...e,sha256:sha(blobs.get(e.id))}))));
  for (const file of ['LICENSE.txt','ag-grid.css','ag-theme-alpine.css']) put(join(base,'styles',file),run('tar',['-xOf',styles,'package/'+file]));
  put(join(base,'package.json'),json({name:'@ag-grid-community/core',private:true,exports:'./community-modules/core/src/ts/main.ts'}));
  console.log(name,files.length,'Git blobs verified');
  config('private/'+name+'.json',rel,'judge.mjs');
}
for (const [, ,base] of revisions) for(const file of ['demo.js','style.css']) put(join(base,file),readFileSync('private/host/'+file));
for(const file of ['scenario.mjs','brief.txt']) put('public/'+file,readFileSync('private/host/'+file));
config('public/project.json','app','scenario.mjs');
