import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
function put(file,bytes){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(bytes)),'Changed '+file);
  else writeFileSync(file,bytes,{flag:'wx'});
}
const json=(file,value)=>put(file,JSON.stringify(value,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
const assets=['tinymce.js','themes/silver/theme.js','icons/default/icons.js','skins/ui/oxide/skin.css',
  'skins/ui/oxide/content.inline.css','license.txt',
  ...['lists','link','searchreplace','autosave','wordcount'].map(name=>'plugins/'+name+'/plugin.js')];
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'],url=pair[side+'URL'];
  const file=pair.name+'-'+version+'.tgz';
  assert.equal(url,pair.registry+'/-/'+file);
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(file,bytes);
  const get=name=>run('tar','-xOf',file,'package/'+name);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const manifest={};
  for(const name of assets){
    const body=get(name);
    if(name==='tinymce.js')assert(body.length>96*1024);
    put(root+'/'+name,body);
    manifest[name]=createHash('sha256').update(body).digest('hex');
  }
  json(side+'.manifest.json',{version,url,integrity,manifest});
  copyFileSync('host/demo.js',root+'/demo.js');
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,manifest['tinymce.js']);
}
for(const name of ['scenario.mjs','scenario.md'])copyFileSync('host/'+name,'../public/'+name);
project('../public/project.json','app','scenario.mjs');
