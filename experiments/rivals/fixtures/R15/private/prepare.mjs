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
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const {get,url,pkg}=archive({name:pair.name,version,integrity});
  const manifest={};
  function source(file,bytes){
    put(root+'/'+file,bytes);
    manifest[file]=createHash('sha256').update(bytes).digest('hex');
  }
  const code=get('dist/joint.js');
  assert.ok(code.length>=96*1024);
  source('dist/joint.js',code);
  source('dist/joint.css',get('dist/joint.css'));
  source('LICENSE',get('LICENSE'));
  const support=dependencies.filter(dep=>!dep.side||dep.side===side);
  for(const dep of support){
    if(dep.name!=='underscore')assert.equal(pkg.dependencies[dep.name],dep.version);
    const dependency=archive(dep);
    const base='node_modules/'+dep.name+'/';
    const license=dep.name==='jquery'?'LICENSE.txt':'LICENSE';
    source(base+'index.js',dependency.get(dep.entry));
    source(base+license,dependency.get(license));
  }
  json(side+'.manifest.json',{version,url,integrity,dependencies:support,bytes:code.length,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,code.length,manifest['dist/joint.js']);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
