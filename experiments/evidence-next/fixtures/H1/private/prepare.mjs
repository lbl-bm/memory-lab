import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {posix,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
process.chdir(import.meta.dirname);
const {repo,old,fixed}=JSON.parse(readFileSync('selection.json')).attemptOrder[1];
assert.equal(repo,'xtermjs/xterm.js');
const cmd=(args,input)=>execFileSync('git',args,{input,windowsHide:true,maxBuffer:16*1024*1024});
const git=(...args)=>cmd(['-C','upstream.git',...args]).toString().trim();
if(!existsSync('upstream.git')){
  cmd(['init','-q','--bare','upstream.git']);
  git('remote','add','origin','https://github.com/xtermjs/xterm.js.git');
  git('fetch','--depth=2','--no-tags','origin',fixed);
}
assert.equal(git('rev-list','-1','--parents',fixed),fixed+' '+old);
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,data)=>put(file,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id:'H1',root,entry:root+'/demo.js',scenario});
for(const [side,ref,root] of [['old',old,'../public/app'],['fixed',fixed,'fixed-app']]){
  const entries=git('ls-tree','-r',ref,'src/browser','src/common','LICENSE','css/xterm.css').split('\n')
    .filter(line=>!/\.test\.|TestUtils/.test(line)).map(line=>line.match(/^100644 blob ([0-9a-f]{40})\t([\w./-]+)$/));
  const data=cmd(['-C','upstream.git','cat-file','--batch'],entries.map(e=>e[1]).join('\n')+'\n');
  const manifest={};
  let at=0;
  for(const [,id,file] of entries){
    const end=data.indexOf(10,at);
    const [oid,type,size]=data.toString('utf8',at,end).split(' ');
    assert(oid===id&&type==='blob'&&!file.includes('..'));
    const bytes=data.subarray(end+1,end+1+Number(size));
    assert.equal(createHash('sha1').update('blob '+size+'\0').update(bytes).digest('hex'),id);
    const source=bytes.toString().replace(/(from\s+['"])((?:browser|common)\/[\w/]+)(['"])/g,
      (_,start,path,last)=>start+'./'+posix.relative(posix.dirname(file),'src/'+path)+last);
    put(root+'/'+file,source);
    if(file.endsWith('.d.ts')&&source.includes('export const enum'))put(root+'/'+file.replace('.d.ts','.ts'),source);
    manifest[file]={blob:id,sha256:createHash('sha256').update(source).digest('hex')};
    at=end+2+Number(size);
  }
  json(side+'.manifest.json',{ref,manifest});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,ref,Object.keys(manifest).length);
}
for(const f of ['scenario.md','scenario.mjs'])put('../public/'+f,readFileSync('host/'+f));
project('../public/project.json','app','scenario.mjs');
