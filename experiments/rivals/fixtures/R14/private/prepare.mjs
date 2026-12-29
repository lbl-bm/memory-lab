import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {esbuild} from '../../../../src/build-dependencies.mjs';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependencies}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert.ok(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
assert.equal(esbuild.version,'0.24.0');
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const base='modules/'+side,packages=[],manifest={};
  for(const p of [pair,...dependencies]){
    const {name}=p,version=p.version??p[side],integrity=p.integrity??p[side+'Integrity'];
    const file=name.split('/').at(-1)+'-'+version+'.tgz';
    const url='https://registry.npmjs.org/'+name+'/-/'+file;
    const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
    assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
    put(file,bytes);
    const dest=base+'/node_modules/'+name;
    mkdirSync(dest,{recursive:true});
    run('tar','-xf',file,'-C',dest,'--strip-components','1','package/package.json',
      name==='lodash-es'?'package/*.js':'package/es/*.js','package/LICENSE');
    const pkg=JSON.parse(readFileSync(dest+'/package.json'));
    assert.equal(pkg.name,name);
    assert.equal(pkg.version,version);
    const license='licenses/'+name.split('/').at(-1)+'/LICENSE';
    const text=readFileSync(dest+'/LICENSE');
    put(root+'/'+license,text);
    manifest[license]=sha256(text);
    packages.push({name,version,url,integrity});
  }
  const built=await esbuild.build({absWorkingDir:resolve(base),entryPoints:['node_modules/@antv/x6/es/index.js'],
    platform:'browser',bundle:true,format:'esm',mainFields:['module','main'],treeShaking:false,
    minify:false,legalComments:'inline',write:false,metafile:true,logLevel:'silent'});
  const inputs=Object.keys(built.metafile.inputs);
  assert(inputs.every(f=>packages.some(p=>f.startsWith('node_modules/'+p.name+'/'))));
  const source=built.outputFiles[0].contents;
  assert(source.length>=96*1024);
  assert.equal(Buffer.from(source).includes('onCellChangeAny'),side==='fixed');
  put(root+'/dist/x6.js',source);
  manifest['dist/x6.js']=sha256(source);
  json(side+'.manifest.json',{version:pair[side],packages,esbuild:esbuild.version,
    modules:inputs.length,bytes:source.length,manifest});
  json(root+'/package.json',{private:true,type:'module'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,pair[side],inputs.length,source.length,manifest['dist/x6.js']);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
