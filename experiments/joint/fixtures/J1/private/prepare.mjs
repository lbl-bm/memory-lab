import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair],dependency}=JSON.parse(readFileSync('selection.json'));
assert.equal(pair.name,'slickgrid');
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:8*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
function archive({name,version,integrity}){
  const filename=name+'-'+version+'.tgz';
  if(!existsSync(filename))put(filename,run('curl.exe','-fsSL','--retry','2','https://registry.npmjs.org/'+name+'/-/'+filename));
  assert.equal('sha512-'+createHash('sha512').update(readFileSync(filename)).digest('base64'),integrity);
  const get=file=>run('tar','-xOf',filename,'package/'+file);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,name);
  assert.equal(pkg.version,version);
  return get;
}
const sortable=archive(dependency);
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const source=archive({name:pair.name,version,integrity});
  assert.equal(JSON.parse(source('package.json')).dependencies.sortablejs,'^1.15.1');
  const manifest={};
  const core=source('dist/browser/slick.core.js');
  for(const [file,data] of [
    ['slick.core.js',Buffer.concat([core,Buffer.from('\nmodule.exports = Slick;\n')])],
    ...['interactions','grid','groupitemmetadataprovider','dataview'].map(id=>{
      const file='slick.'+id+'.js';
      return [file,source('dist/browser/'+file)];
    }),
    ['slick.draggablegrouping.js',source('dist/browser/plugins/slick.draggablegrouping.js')],
    ...['grid','draggablegrouping'].map(id=>{
      const file='slick.'+id+'.css';
      return [file,source('dist/styles/css/'+file)];
    }),
    ['LICENSE',source('LICENSE')],['Sortable.js',sortable('Sortable.js')],['Sortable-LICENSE',sortable('LICENSE')]
  ]){
    put(root+'/'+file,data);
    manifest[file]=createHash('sha256').update(data).digest('hex');
  }
  json(side+'.manifest.json',{version,integrity,dependency,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,pair.name,version);
}
for(const file of ['scenario.mjs','scenario.md'])put('../public/'+file,readFileSync('host/'+file));
project('../public/project.json','app','scenario.mjs');
