import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id}=JSON.parse(readFileSync('selection.json'));
const source=file=>readFileSync('host/'+file,'utf8').replaceAll('\r\n','\n');
function put(file,text){
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,text);
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
const fixes={
  directory:['dimensions.js','Object.assign(next[axis],patch[axis]);','next[axis]={...next[axis],...patch[axis]};'],
  archive:['presentation.js',"return derive(style,{face:'small',handler:null});","return derive(plain,{face:'small',handler:null,highlight:style.highlight});"]
};
const files=readdirSync('host').filter(f=>/\.(?:js|css)$/.test(f)).sort();
for(const [name,apply] of Object.entries({old:[],directory:['directory'],archive:['archive'],fixed:['directory','archive']})){
  const root=name==='old'?'../public/app':name+'-app';
  const sources=Object.fromEntries(files.map(file=>[file,source(file)]));
  for(const fix of apply){
    const [file,before,after]=fixes[fix];
    assert.equal(sources[file].split(before).length,2);
    sources[file]=sources[file].replace(before,after);
  }
  const manifest={};
  for(const [file,text] of Object.entries(sources)){
    put(root+'/'+file,text);
    manifest[file]=createHash('sha256').update(text).digest('hex');
  }
  json(name+'.manifest.json',{apply,manifest});
  project(name+'.json',root,'judge.mjs');
}
for(const file of ['scenario.md','scenario.mjs'])put('../public/'+file,source(file));
project('../public/project.json','app','scenario.mjs');
