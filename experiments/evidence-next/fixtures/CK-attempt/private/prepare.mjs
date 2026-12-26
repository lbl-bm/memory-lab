import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
process.chdir(import.meta.dirname);
const {old,fixed}=JSON.parse(readFileSync('selection.json')).attemptOrder[0];
const cmd=(file,args,input)=>execFileSync(file,args,{windowsHide:true,maxBuffer:32*1024*1024,input});
const git=(...args)=>cmd('git',['-C','upstream.git',...args]).toString().trim();
if(!existsSync('upstream.git')){
  cmd('git',['init','--bare','-q','upstream.git']);
  git('remote','add','origin','https://github.com/ckeditor/ckeditor5.git');
  git('fetch','--depth=2','--no-tags','--filter=blob:none','origin',fixed);
}
assert.equal(git('rev-list','-1','--parents',fixed),fixed+' '+old);
const tgz='lodash-es-4.17.21.tgz';
if(!existsSync(tgz))cmd('curl.exe',['-fsSL','--retry','2','https://registry.npmjs.org/lodash-es/-/'+tgz,'-o',tgz]);
assert.equal(createHash('sha256').update(readFileSync(tgz)).digest('hex'),'777598ac703f02b403ef678cd11bce2150ad788f35c774ea7c9cc241a892cb7b');
function put(f,b){
  mkdirSync(dirname(f),{recursive:true});
  if(existsSync(f))assert(readFileSync(f).equals(Buffer.from(b)),'Changed '+f);
  else writeFileSync(f,b,{flag:'wx'});
}
const json=(f,d)=>put(f,JSON.stringify(d,null,2)+'\n');
for(const [name,ref,root] of [['old',old,'../public/app'],['fixed',fixed,'fixed-app']]){
  const lines=git('ls-tree','-r',ref,'packages/ckeditor5-engine/src','packages/ckeditor5-utils/src','packages/ckeditor5-engine/theme/renderer.css').split('\n');
  const entries=lines.map(l=>l.match(/^100644 blob ([0-9a-f]{40})\t(packages\/[\w./-]+)$/)).filter(Boolean);
  assert.equal(entries.length,lines.length);
  const input=entries.map(e=>e[1]).join('\n')+'\n';
  const missing=cmd('git',['-C','upstream.git','--no-lazy-fetch','cat-file','--batch-check'],input).toString().split('\n').filter(s=>s.endsWith(' missing')).map(s=>s.split(' ')[0]);
  if(missing.length)git('fetch','--no-tags','--no-write-fetch-head','origin',...new Set(missing));
  const batch=cmd('git',['-C','upstream.git','cat-file','--batch'],input);
  let at=0;
  for(const [,id,path] of entries){
    const end=batch.indexOf(10,at),[oid,type,size]=batch.toString('utf8',at,end).split(' ');
    assert(oid===id&&type==='blob'&&!path.includes('..'));
    const body=batch.subarray(end+1,end+1+Number(size));
    assert.equal(createHash('sha1').update('blob '+size+'\0').update(body).digest('hex'),id);
    put(join(root,path),body);
    at=end+2+Number(size);
  }
  const vendor=join(root,'vendor/lodash-es');
  if(!existsSync(vendor)){
    mkdirSync(vendor,{recursive:true});
    cmd('tar',['-xzf',tgz,'-C',vendor,'--strip-components','1']);
  }
  json(root+'/package.json',{private:true,browser:{'@ckeditor/ckeditor5-utils':'./packages/ckeditor5-utils/src/index.ts','lodash-es':'./vendor/lodash-es/lodash.js'}});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  json(name+'.json',{format:'memory-lab-project/1',id:'H1',root,entry:root+'/demo.js',scenario:'judge.mjs'});
}
for(const f of ['scenario.mjs','scenario.md'])put('../public/'+f,readFileSync('host/'+f));
json('../public/project.json',{format:'memory-lab-project/1',id:'H1',root:'app',entry:'app/demo.js',scenario:'scenario.mjs'});
