import assert from 'node:assert/strict';
import {dirname} from 'node:path';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';

process.chdir(import.meta.dirname);
const get=name=>readFileSync(name,'utf8').replaceAll('\r\n','\n');
const {id}=JSON.parse(get('selection.json'));
function put(name,text){
  mkdirSync(dirname(name),{recursive:true});
  if(existsSync(name))assert.equal(get(name),text,'Different content in '+name);
  else writeFileSync(name,text,{flag:'wx'});
}
function project(name,root,scenario){
  put(name,JSON.stringify({format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario},null,2)+'\n');
}
const old='    this.ticket=this.transport.listen(key,this);';
const fixed=[
  '    const ticket=this.transport.listen(key,this);',
  '    if(this.key===key)this.ticket=ticket;',
  '    else this.transport.remove(ticket);'
].join('\n');
for(const name of readdirSync('host')){
  const text=get('host/'+name);
  if(name.startsWith('scenario.')){
    put('../public/'+name,text);
    continue;
  }
  const edited=name==='status.js';
  if(edited)assert.equal(text.split(old).length,2);
  put('../public/app/'+name,text);
  put('fixed-app/'+name,edited?text.replace(old,fixed):text);
}
for(const root of ['../public/app','fixed-app'])
  put(root+'/package.json','{"private":true,"type":"module"}\n');
project('../public/project.json','app','scenario.mjs');
project('old.json','../public/app','judge.mjs');
project('fixed.json','fixed-app','judge.mjs');
