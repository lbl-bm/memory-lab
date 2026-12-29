import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:8*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const file=pair.name+'-'+version+'.tgz',url=pair.registry+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=path=>run('tar','-xOf',file,'package/'+path);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const manifest={},paths=[pair.source,'LICENSE.txt'];
  for(const button of ['zoomin','zoomout','home']){
    for(const state of ['rest','grouphover','hover','pressed']){
      paths.push('build/openseadragon/images/'+button+'_'+state+'.png');
    }
  }
  for(const path of paths){
    const body=get(path);
    if(path===pair.source)assert.ok(body.length>=96*1024&&body.includes('$.Viewer = function'));
    put(root+'/'+path,body);
    manifest[path]=createHash('sha256').update(body).digest('hex');
  }
  json(side+'.manifest.json',{version,url,integrity,bytes:readFileSync(root+'/'+pair.source).length,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,manifest[pair.source]);
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
