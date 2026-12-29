import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:64*1024*1024});
const json=(file,data)=>writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const file=pair.name+'-'+version+'.tgz',url=pair.registry+'/-/'+file;
  const bytes=existsSync(file)?readFileSync(file):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  if(!existsSync(file))writeFileSync(file,bytes,{flag:'wx'});
  const pkg=JSON.parse(run('tar','-xOf',file,'package/package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  assert.equal(pkg.vscodeRef,pair[side+'Git']);
  mkdirSync(root,{recursive:true});
  run('tar','-xf',file,'-C',root,'--strip-components','1','package/esm','package/LICENSE','package/ThirdPartyNotices.txt');
  const manifest={};
  const walk=prefix=>{
    for(const ent of readdirSync(join(root,prefix),{withFileTypes:true})){
      const name=prefix+ent.name;
      if(ent.isDirectory())walk(name+'/');
      else manifest[name]=createHash('sha256').update(readFileSync(join(root,name))).digest('hex');
    }
  };
  walk('esm/');
  const codicons=root+'/esm/vs/base/browser/ui/codicons/codicon/';
  const ttf=readFileSync(codicons+'codicon.ttf').toString('base64');
  const css=readFileSync(codicons+'codicon.css','utf8');
  writeFileSync(root+'/icons.css',css.replace('./codicon.ttf','data:font/ttf;base64,'+ttf));
  json(root+'/package.json',{private:true,browser:{
    './esm/vs/base/browser/ui/codicons/codicon/codicon.css':'./icons.css'
  }});
  const hover='esm/vs/editor/contrib/hover/browser/markdownHoverParticipant.js';
  assert.equal(readFileSync(root+'/'+hover,'utf8').includes('store.add(new WorkbenchHoverDelegate('),side==='fixed');
  const jsBytes=Object.keys(manifest).filter(name=>name.endsWith('.js'))
    .reduce((sum,name)=>sum+readFileSync(join(root,name)).length,0);
  assert.ok(jsBytes>=96*1024);
  json(side+'.manifest.json',{version,url,integrity,vscodeRef:pkg.vscodeRef,manifest});
  writeFileSync(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,Object.keys(manifest).length,'ESM files');
}
for(const name of ['scenario.mjs','scenario.md'])writeFileSync('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
