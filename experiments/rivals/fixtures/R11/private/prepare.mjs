import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies:[engine]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
function release({name,registry,version,integrity},paths){
  const file=name+'-'+version+'.tgz',url=registry+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=path=>run('tar','-xOf',file,'package/'+path);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,name);
  assert.equal(pkg.version,version);
  const contents=paths.map(path=>[name+'/'+path,get(path)]);
  const manifest={};
  for(const [path,source] of contents){
    if(path.endsWith('.js'))assert(source.length>=96*1024);
    manifest[path]={sha256:createHash('sha256').update(source).digest('hex'),bytes:source.length};
  }
  return {contents,record:{name,version,url,integrity,manifest}};
}
const common=release(engine,['dist/hyperformula.full.js','LICENSE.txt']);
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const grid=release({...pair,version:pair[side],integrity:pair[side+'Integrity']},
    ['dist/handsontable.full.js','styles/handsontable.css','styles/ht-theme-main.css','LICENSE.txt']);
  for(const [name,content] of [...grid.contents,...common.contents])put(root+'/'+name,content);
  json(side+'.manifest.json',{...grid.record,dependencies:[common.record]});
  json(root+'/package.json',{private:true,type:'commonjs'});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,grid.record.version,grid.record.manifest);
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
