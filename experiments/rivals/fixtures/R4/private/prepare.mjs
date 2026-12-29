import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {promisify} from 'node:util';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
const lock=JSON.parse(readFileSync('dependencies.json'));
const opts={windowsHide:true,maxBuffer:32*1024*1024};
const tar=(...args)=>execFileSync('tar',args,opts);
const sha256=data=>createHash('sha256').update(data).digest('hex');
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
async function archive(name,version,integrity){
  const file=name.split('/').at(-1)+'-'+version+'.tgz';
  const url='https://registry.npmjs.org/'+name+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):(await promisify(execFile)('curl',
    ['-fsSL','--retry','2',url],{...opts,encoding:'buffer'})).stdout;
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const pkg=JSON.parse(tar('-xOf',file,'package/package.json'));
  assert.equal(pkg.name,name);
  assert.equal(pkg.version,version);
  return {file,url};
}
function unpack(file,root,main){
  const paths=tar('-tf',file).toString().split(/\r?\n/).filter(f=>main?
    /^package\/(?:lib\/.+\.js|LICENSE)$/.test(f):
    /^package\/(?:package\.json|index\.js|(?:lib|src)\/.+\.js|dist\/[^/]+(?<!\.min)\.js|tslib(?:\.es6)?\.js|(?:license|copyright|notice)[^/]*)$/i.test(f));
  assert(paths.length>0&&paths.every(f=>!f.includes('..')&&!f.includes('\\')));
  mkdirSync(root,{recursive:true});
  tar('-xf',file,'-C',root,'--strip-components','1',...paths);
  return paths.map(p=>p.slice('package/'.length));
}
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const {file,url}=await archive(pair.name,version,integrity);
  const map=JSON.parse(tar('-xOf',file,'package/dist/g2.min.js.map'));
  // The published webpack map records exact transitive dependencies used by that release.
  const dependencies={};
  for(const path of map.sources.filter(s=>s.includes('node_modules/'))){
    const [,scope,base,ver]=path.match(/node_modules\/_(@antv_)?([a-z\d-]+)@(\d+\.\d+\.\d+)@/);
    const name=(scope?'@antv/':'')+base;
    assert(!dependencies[name]||dependencies[name].version===ver);
    const digest=lock[name+'@'+ver];
    assert(digest);
    dependencies[name]={version:ver,integrity:digest};
  }
  assert.equal(Object.keys(dependencies).length,21);
  // Two CommonJS renderer dependencies declared in the packages but absent in the maps.
  for(const [name,version] of [['@antv/g-math','0.1.1'],['detect-browser','4.8.0']]){
    dependencies[name]={version,integrity:lock[name+'@'+version]};
  }
  const names=Object.keys(dependencies).sort();
  const paths=unpack(file,root,true);
  const bytes=paths.filter(p=>p.endsWith('.js')).reduce((n,p)=>n+readFileSync(root+'/'+p).length,0);
  assert(bytes>=96*1024);
  for(let i=0;i<names.length;i+=5)await Promise.all(names.slice(i,i+5).map(async name=>{
    const dep=dependencies[name];
    const {file}=await archive(name,dep.version,dep.integrity);
    unpack(file,root+'/node_modules/'+name,false);
  }));
  const manifest=Object.fromEntries(paths.sort().map(p=>[p,sha256(readFileSync(root+'/'+p))]));
  json(side+'.manifest.json',{version,url,integrity,dependencies,bytes,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,bytes,paths.length-1,'modules',names.length,'dependencies');
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
