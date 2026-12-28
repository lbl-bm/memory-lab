import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:16*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
function archive({name,version,integrity}){
  const file=name+'-'+version+'.tgz';
  const url='https://registry.npmjs.org/'+name+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=path=>run('tar','-xOf',file,'package/'+path);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,name);
  assert.equal(pkg.version,version);
  return {url,get,pkg};
}
const support=[];
for(const dep of dependencies){
  const {get,pkg}=archive(dep);
  assert.equal(pkg.main,dep.entry);
  const base='node_modules/'+dep.name+'/';
  const license=dep.name==='jquery'?'LICENSE.txt':'LICENSE';
  support.push([base+'index.js',get(dep.entry)],[base+license,get(license)]);
}
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const {get,url}=archive({name:pair.name,version,integrity});
  const manifest={};
  for(const [file,bytes] of [
    ['joint.js',get('dist/joint.js')],['joint.css',get('dist/joint.css')],['LICENSE',get('LICENSE')],...support
  ]){
    put(root+'/'+file,bytes);
    manifest[file]=createHash('sha256').update(bytes).digest('hex');
  }
  json(side+'.manifest.json',{version,url,integrity,dependencies,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,manifest['joint.js']);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
