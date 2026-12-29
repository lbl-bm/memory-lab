import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,negative}=JSON.parse(readFileSync('selection.json'));
assert.equal(id,'P3');
assert.equal(negative,true);
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
function project(file,root,scenario){
  const data={format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario};
  put(file,JSON.stringify(data,null,2)+'\n');
}
for(const name of readdirSync('host').sort()){
  const source=readFileSync('host/'+name,'utf8');
  if(name==='scenario.mjs'||name==='scenario.md'){
    put('../public/'+name,source);
    continue;
  }
  assert.match(name,/\.(js|css)$/);
  put('../public/app/'+name,source);
  let other=source;
  if(name==='presets.js'){
    const old='const mix=strip.mix.fork();';
    assert.equal(source.split(old).length,2);
    other=source.replace(old,'const mix=strip.mix;');
  }
  put('fixed-app/'+name,other);
}
project('old.json','../public/app','judge.mjs');
project('fixed.json','fixed-app','judge.mjs');
project('../public/project.json','app','scenario.mjs');
