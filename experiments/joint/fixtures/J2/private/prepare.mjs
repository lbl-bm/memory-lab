import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

process.chdir(import.meta.dirname);
const {id,attemptOrder:[pair]}=JSON.parse(readFileSync('selection.json'));
assert.equal(pair.name,'paper');
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:32*1024*1024});
function put(file,body){
  mkdirSync(dirname(file),{recursive:true});
  if(existsSync(file))assert(readFileSync(file).equals(Buffer.from(body)),'Changed '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json=(file,data)=>put(file,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id,root,entry:root+'/demo.js',scenario});
for(const [side,root] of [['old','../public/app'],['fixed','fixed-app']]){
  const version=pair[side],integrity=pair[side+'Integrity'];
  const archive=pair.name+'-'+version+'.tgz',url=pair.registry+'/-/'+archive;
  const bytes=existsSync(archive)?readFileSync(archive):run('curl','-fsSL','--retry','2',url);
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),integrity);
  put(archive,bytes);
  const get=name=>run('tar','-xOf',archive,'package/'+name);
  const pkg=JSON.parse(get('package.json'));
  assert.equal(pkg.name,pair.name);
  assert.equal(pkg.version,version);
  const manifest={};
  for(const [name,data] of [['paper-core.js',get('dist/paper-core.js')],['LICENSE.txt',get('LICENSE.txt')]]){
    put(root+'/'+name,data);
    manifest[name]=createHash('sha256').update(data).digest('hex');
  }
  json(side+'.manifest.json',{version,url,integrity,manifest});
  json(root+'/package.json',{private:true,type:'commonjs'});
  // The published browser file also contains two guarded imports for Node.
  for(const name of ['self','extend'])put(root+'/node/'+name+'.js',"throw Error('Node module in browser');\n");
  put(root+'/demo.js',readFileSync('host/demo.js'));
  project(side+'.json',root,'judge.mjs');
  console.log(side,version,manifest['paper-core.js']);
}
for(const name of ['scenario.mjs','scenario.md'])put('../public/'+name,readFileSync('host/'+name));
project('../public/project.json','app','scenario.mjs');
