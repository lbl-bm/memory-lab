import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[core],dependencies:[ui]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function put(path,body){
  mkdirSync(dirname(path),{recursive:true});
  if(existsSync(path))assert(readFileSync(path).equals(Buffer.from(body)),'Changed '+path);
  else writeFileSync(path,body,{flag:'wx'});
}
const json=(path,data)=>put(path,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const manifest={};
  const include=(path,bytes)=>{
    put(root+'/'+path,bytes);
    manifest[path]={sha256:sha(bytes),bytes:bytes.length};
  };
  for(const dep of [core,ui]){
    const {name,registry}=dep,version=dep[side],file=name+'-'+version+'.tgz';
    const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',registry+'/-/'+file);
    assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),dep[side+'Integrity']);
    put(file,bytes);
    const get=path=>run('tar','-xOf',file,'package/'+path);
    const pkg=JSON.parse(get('package.json'));
    assert.equal(pkg.name,name);
    assert.equal(pkg.version,version);
    if(dep===ui)assert.equal(pkg.peerDependencies['survey-core'],core[side]);
    const src=get(pkg.module);
    assert(src.length>=96*1024);
    include(name+'/'+pkg.module,src);
    if(dep===core)include(name+'/survey-core.css',get('survey-core.css'));
  }
  const license=existsSync(root+'/LICENSE')?readFileSync(root+'/LICENSE'):run('curl','-fsSL','--retry','2',
    'https://raw.githubusercontent.com/'+core.repo+'/'+core[side+'Git']+'/LICENSE');
  assert.equal(sha(license),'ef2cef07ff83d3ab514f530d85b8b86eb5979f2897eabb875cb69c2bbd8ee611');
  include('LICENSE',license);
  json(side+'.manifest.json',{version:core[side],manifest});
  json(root+'/package.json',{private:true,type:'module',browser:{'survey-core':'./survey-core/fesm/survey-core.mjs'}});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,core[side],manifest);
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
