import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
const get=url=>run('curl','-fsSL','--retry','2',url);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const file='vtable-'+version+'.tgz';
  const url='https://registry.npmjs.org/'+pair.name+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):get(url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const unpack=path=>run('tar','-xOf',file,'package/'+path);
  const pkg=JSON.parse(unpack('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const source=unpack('dist/vtable.js');
  assert.ok(source.length>=96*1024);
  put(root+'/dist/vtable.js',source);
  const licenseUrl='https://raw.githubusercontent.com/'+pair.repo+'/'+pair[side+'Git']+'/LICENSE';
  const license=existsSync(root+'/LICENSE')?readFileSync(root+'/LICENSE'):get(licenseUrl);
  assert.equal(sha256(license),'c938403ee99774c305d734fe77774527fb20a90a5e896de4a83e2e513555b757');
  put(root+'/LICENSE',license);
  const manifest={'dist/vtable.js':sha256(source),LICENSE:sha256(license)};
  json(side+'.manifest.json',{version,url,integrity,dependencies,licenseUrl,bytes:source.length,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,source.length,manifest);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
