import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[lib],dependencies:[runtime]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const manifest={};
  for(const dep of [runtime,lib]){
    const version=dep.version??dep[side],integrity=dep.integrity??dep[side+'Integrity'];
    const file=dep.name+'-'+version+'.tgz',url=dep.registry+'/-/'+file;
    const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
    assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
    put(file,bytes);
    const get=path=>run('tar','-xOf',file,'package/'+path);
    const pkg=JSON.parse(get('package.json'));
    assert.equal(pkg.name,dep.name);
    assert.equal(pkg.version,version);
    for(const src of ['LICENSE',...dep===lib?['dist/index.full.mjs','dist/index.css']:['dist/vue.esm-browser.js']]){
      const path=dep.name+'/'+src,body=get(src);
      if(src.endsWith('js'))assert(body.length>=96*1024);
      put(root+'/'+path,body);
      manifest[path]={sha256:createHash('sha256').update(body).digest('hex'),bytes:body.length};
    }
  }
  json(side+'.manifest.json',{version:lib[side],manifest});
  json(root+'/package.json',{private:true,type:'module',browser:{vue:'./vue/dist/vue.esm-browser.js'}});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,lib[side],Object.keys(manifest));
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
