import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
const run=(exe,...args)=>execFileSync(exe,args,{windowsHide:true,maxBuffer:64*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert.ok(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,obj)=>put(file,JSON.stringify(obj,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const file='core-'+version+'.tgz',url=pair.registry+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const pkg=JSON.parse(run('tar','-xOf',file,'package/package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const files=run('tar','-tf',file).toString().trim().split(/\r?\n/)
    .filter(f=>f.endsWith('.js')||['package/license.md','package/NOTICE.md'].includes(f)).sort();
  const core=root+'/core';
  mkdirSync(core,{recursive:true});
  run('tar','-xf',file,'-C',core,'--strip-components','1','package/*.js','package/license.md','package/NOTICE.md');
  const manifest={};
  let jsBytes=0;
  for(const item of files){
    const path='core/'+item.slice('package/'.length),source=readFileSync(root+'/'+path);
    if(item.endsWith('.js'))jsBytes+=source.length;
    manifest[path]=createHash('sha256').update(source).digest('hex');
  }
  assert.ok(jsBytes>=96*1024);
  assert.equal(files.length,2274);
  assert.equal(readFileSync(core+'/Materials/Node/nodeMaterial.js','utf8')
    .includes('hasSerializedImageProcessingConfiguration'),side==='fixed');
  json(side+'.manifest.json',{version,url,integrity,jsBytes,manifest});
  json(root+'/package.json',{private:true,type:'module'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,files.length,jsBytes);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
