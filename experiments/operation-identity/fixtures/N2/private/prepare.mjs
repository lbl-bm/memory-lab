import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const [choice]=JSON.parse(readFileSync('selection.json')).attemptOrder;
const integrity={
  '10.13.0':'PnEuosEJ+zg+/F/M7tP0r4y2ytk1r04qm212YqQXV21nuSc7HL8OuMx1GsGYOH3vtR/+w0fSnnmIt1TPmbhMVA==',
  '10.14.0':'D7ap6uop/JQ2HEPUK2MvQB8oky+YPknzE7RbsTNGIz/PSV+2S8Hba3R8Z/sU7VujOqdd3jc2WucfHTfGsztnPQ=='
};
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,data)=>put(file,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id:'N2',root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=choice[side];
  assert(choice.package==='konva'&&Object.hasOwn(integrity,version));
  const file='konva-'+version+'.tgz';
  const url='https://registry.npmjs.org/konva/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):execFileSync('curl',['-fsSL','--retry','2',url],{windowsHide:true});
  assert.equal(createHash('sha512').update(bytes).digest('base64'),integrity[version]);
  put(file,bytes);
  const extracted='package-'+version;
  mkdirSync(extracted,{recursive:true});
  execFileSync('tar',['-xf',file,'-C',extracted,'--strip-components=1','package/lib','package/LICENSE'],{windowsHide:true});
  const manifest={};
  for(const path of readdirSync(extracted,{recursive:true}).map(p=>p.replaceAll('\\','/')).sort()){
    if(path!=='LICENSE'&&!path.endsWith('.js'))continue;
    const source=readFileSync(extracted+'/'+path);
    put(root+'/'+path,source);
    manifest[path]=createHash('sha256').update(source).digest('hex');
  }
  json(side+'.manifest.json',{url,integrity:'sha512-'+integrity[version],manifest});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,Object.keys(manifest).length);
}
for(const name of ['scenario.md','scenario.mjs'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
