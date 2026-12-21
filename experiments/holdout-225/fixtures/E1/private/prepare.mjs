import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname} from 'node:path';

process.chdir(join(import.meta.dirname,'..'));
const {repo,old,fixed}=JSON.parse(readFileSync('private/selection.json')).attemptOrder[0];
const gitDir='private/upstream.git';
const run=(args,input)=>execFileSync('git',args,{input,windowsHide:true,maxBuffer:16*1024*1024});
const git=(...args)=>run(['-C',gitDir,...args]).toString().trim();
if (!existsSync(gitDir)) {
  run(['init','--bare','-q',gitDir]);
  git('remote','add','origin','https://github.com/'+repo+'.git');
  git('config','remote.origin.promisor','true');
  git('config','remote.origin.partialclonefilter','blob:none');
  git('fetch','--no-tags','--depth=2','--filter=blob:none','origin',fixed);
}
assert.equal(git('rev-list','-1','--parents',fixed),fixed+' '+old);
assert.equal(git('diff','--name-only',old,fixed),'packages/lexical/src/LexicalGC.ts\npackages/lexical/src/nodes/__tests__/unit/LexicalGC.test.tsx');
const names=['lexical','history','rich-text','clipboard','selection','html','utils'];
const dirs=names.map(n=>'packages/'+(n==='lexical'?n:'lexical-'+n)+'/src');
const browser=Object.fromEntries(names.map((n,i)=>[i?'@lexical/'+n:n,'./'+dirs[i]+'/index.ts']));
for (const n of ['canUseDOM','caretFromPoint','environment','invariant']) browser['shared/'+n]='./packages/shared/src/'+n+'.ts';
const entries=rev=>git('ls-tree','-r',rev,'LICENSE','packages/shared/src',...dirs).split('\n').map(row=>{
  const [,id,file]=row.match(/^100644 blob ([a-f0-9]{40})\t([a-zA-Z0-9_./-]+)$/);
  assert(!file.includes('..'));
  return {file,id};
}).filter(({file})=>!file.includes('__tests__')&&(!file.startsWith('packages/shared/')||Object.values(browser).includes('./'+file)));
const ids=[...new Set([...entries(old),...entries(fixed)].map(e=>e.id))];
const batch=(mode)=>run(['-C',gitDir,'--no-lazy-fetch','cat-file','--batch'+mode],ids.join('\n')+'\n');
const missing=batch('-check').toString().trim().split('\n').filter(l=>l.endsWith(' missing')).map(l=>l.split(' ')[0]);
if(missing.length) git('-c','fetch.negotiationAlgorithm=noop','fetch','--no-tags','--no-write-fetch-head','origin',...missing);
const blobs=new Map(), bytes=batch('');
let off=0;
for(const id of ids){
  const start=bytes.indexOf(10,off)+1;
  const [oid,type,length]=bytes.toString('utf8',off,start-1).split(' ');
  assert(oid===id && type==='blob');
  const body=bytes.subarray(start,start+Number(length));
  assert.equal(createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex'),id);
  blobs.set(id,body);
  off=start+body.length+1;
}
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file)) assert(readFileSync(file).equals(Buffer.from(body)), 'Differs '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=obj=>JSON.stringify(obj,null,2)+'\n';
const config=(file,root,scenario)=>put(file,json({format:'memory-lab-project/1',id:'E1',root,entry:root+'/demo.js',scenario}));
for(const [name,rev,base,root] of [['old',old,'public/app','../public/app'],['fixed',fixed,'private/fixed-app','fixed-app']]){
  const files=entries(rev);
  for(const {file,id} of files) put(join(base,file),blobs.get(id));
  put('private/'+name+'.manifest.json',json(files.map(e=>({...e,sha256:createHash('sha256').update(blobs.get(e.id)).digest('hex')}))));
  put(base+'/package.json',json({private:true,browser}));
  config('private/'+name+'.json',root,'judge.mjs');
  console.log(name,files.length,'verified git blobs');
}
config('public/project.json','app','scenario.mjs');
for(const file of ['scenario.md','scenario.mjs']) put('public/'+file,readFileSync('private/host/'+file));
for(const base of ['public/app','private/fixed-app']) put(base+'/demo.js',readFileSync('private/host/demo.js'));
