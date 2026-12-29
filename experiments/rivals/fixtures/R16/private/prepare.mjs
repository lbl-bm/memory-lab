import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:64*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const file=pair.name+'-'+version+'.tgz',url='https://registry.npmjs.org/'+pair.name+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=path=>run('tar','-xOf',file,'package/'+path);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const manifest={},entry='build/js/bokeh.js';
  for(const name of [entry,'build/css/bokeh.css','LICENSE']){
    const code=get(name);
    if(name===entry)assert.ok(code.length>=96*1024);
    put(root+'/'+name,code);
    manifest[name]=createHash('sha256').update(code).digest('hex');
  }
  const length=readFileSync(root+'/'+entry).length;
  json(side+'.manifest.json',{version,url,integrity,dependencies,bytes:length,manifest});
  console.log(side,version,length,manifest[entry]);
  json(root+'/package.json',{private:true,type:'commonjs'});
}
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
