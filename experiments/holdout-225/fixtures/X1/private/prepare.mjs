import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {dirname,join,posix} from 'node:path';

process.chdir(import.meta.dirname);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const exec=(program,...args)=>execFileSync(program,args,{windowsHide:true,maxBuffer:5*1024*1024});
const repo='upstream.git';
const git=(...args)=>exec('git','-C',repo,...args);
const {old,fixed}=JSON.parse(readFileSync('selection.json')).attemptOrder[0];
if(!existsSync(repo)){
  exec('git','init','--bare','-q',repo);
  git('remote','add','origin','https://github.com/visjs/vis-timeline.git');
  git('fetch','--depth=2','--no-tags','origin',fixed);
}
assert.equal(git('rev-list','-n1','--parents',fixed).toString().trim(),fixed+' '+old);
assert.deepEqual(git('diff','--name-only',old,fixed).toString().trim().split('\n'),[
  'lib/timeline/Timeline.js','lib/timeline/component/Group.js','lib/timeline/component/ItemSet.js'
]);
function put(path,data){
  mkdirSync(dirname(path),{recursive:true});
  if(existsSync(path))assert(readFileSync(path).equals(Buffer.from(data)),'Differs: '+path);
  else writeFileSync(path,data,{flag:'wx'});
}
const json=(path,data)=>put(path,JSON.stringify(data,null,2)+'\n');
const project=(file,root,scenario)=>json(file,{format:'memory-lab-project/1',id:'X1',root,entry:root+'/demo.js',scenario});
const lock=JSON.parse(git('show',old+':package-lock.json')).dependencies;
const modules={
  'vis-data':['dist/esm.js','LICENSE-MIT','LICENSE-APACHE-2.0'],
  'vis-util':['esm/vis-util.js','LICENSE-MIT','LICENSE-APACHE-2.0'],
  'emitter-component':['index.js','component.json'],
  'moment':['moment.js','LICENSE'],
  'keycharm':['keycharm.js','LICENSE-MIT','LICENSE-APACHE-2.0'],
  'propagating-hammerjs':['propagating.js','LICENSE'],
  '@egjs/hammerjs':['dist/hammer.esm.js','LICENSE.md']
};
mkdirSync('dependencies',{recursive:true});
const vendor=[],deps=[];
for(const [name,files] of Object.entries(modules)){
  const {version,resolved,integrity}=lock[name];
  assert(resolved.startsWith('https://registry.npmjs.org/'+name+'/-/'));
  const file='dependencies/'+posix.basename(resolved);
  if(!existsSync(file))exec('curl.exe','-fsSL','--retry','2',resolved,'-o',file);
  const data=readFileSync(file);
  const [algorithm,hash]=integrity.split('-');
  assert.equal(createHash(algorithm).update(data).digest('base64'),hash);
  deps.push({name,version,resolved,integrity,sha256:sha(data),files});
  for(const entry of files)vendor.push(['vendor/'+name+'/'+entry,exec('tar','-xOf',file,'package/'+entry)]);
}
for(const [side,ref,root] of [['old',old,'../public/app'],['fixed',fixed,'fixed-app']]){
  const inputs=[];
  json(join(root,'package.json'),{private:true,type:'commonjs'});
  for(const [file,bytes] of vendor)put(join(root,file),bytes);
  const paths=git('ls-tree','-r','--name-only',ref,'lib').toString().trim().split('\n');
  for(const file of ['LICENSE.md','LICENSE.Apache-2.0.txt','LICENSE.MIT.txt',...paths]){
    if(file.startsWith('lib/')&&!/\.(css|js)$/.test(file))continue;
    if(file.startsWith('lib/bundle-'))continue;
    const bytes=git('show',ref+':'+file);
    // Resolve bare package imports to the local, unminified distribution.
    // Preserve all source lines including the original grouping and event logic.
    const body=bytes.toString().replace(/(from\s+|require\()(['"])([\w@/-]+)\2/g,(all,prefix,q,name)=>{
      if(!Object.hasOwn(modules,name))return all;
      return prefix+q+posix.relative(posix.dirname(file),'vendor/'+name+'/'+modules[name][0])+q;
    });
    inputs.push({file,upstream:sha(bytes),sha256:sha(body)});
    put(join(root,file),body);
  }
  for(const file of ['demo.js','style.css'])put(join(root,file),readFileSync('host/'+file));
  json(side+'.manifest.json',{ref,inputs,deps});
  project(side+'.json',root,'judge.mjs');
}
for(const file of ['scenario.mjs','scenario.md'])put('../public/'+file,readFileSync('host/'+file));
project('../public/project.json','app','scenario.mjs');
