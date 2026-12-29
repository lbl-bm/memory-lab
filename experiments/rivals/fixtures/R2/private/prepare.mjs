import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'],commit=pair[side+'Git'];
  const file='virtual-select-'+version+'.tgz';
  const url='https://codeload.github.com/'+pair.repo+'/tar.gz/'+commit;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=path=>run('tar','-xOf',file,'virtual-select-'+commit+'/'+path);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const lock=JSON.parse(get('package-lock.json'));
  for(const {name,version,integrity} of dependencies){
    const dep=lock.packages['node_modules/'+name];
    assert.equal(dep.version,version);
    assert.equal(dep.integrity,integrity);
  }
  const manifest={};
  for(const path of ['dist/virtual-select.js','dist/virtual-select.min.css','LICENSE']){
    const body=get(path);
    put(root+'/'+path,body);
    manifest[path]=createHash('sha256').update(body).digest('hex');
  }
  json(side+'.manifest.json',{version,url,integrity,dependencies,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,manifest);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
