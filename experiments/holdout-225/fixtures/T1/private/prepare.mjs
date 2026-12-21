import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

process.chdir(join(import.meta.dirname,'..'));
const sha = body => createHash('sha256').update(body).digest('hex');
const run = (file,...args) => execFileSync(file,args,{windowsHide:true});
const repo = 'private/upstream.git';
const git = (...args) => run('git','-C',repo,...args);
const {old,fixed} = JSON.parse(readFileSync('private/selection.json')).attemptOrder[0];
if (!existsSync(repo)) {
  run('git','init','-q','--bare',repo);
  git('remote','add','origin','https://github.com/DataTables/DataTablesSrc.git');
  git('fetch','--depth=2','--no-tags','origin',fixed);
}
assert.equal(git('rev-list','-n1','--parents',fixed).toString().trim(),fixed+' '+old);
assert.equal(git('diff','--name-only',old,fixed).toString().trim(),'js/api/api.rows.js');

const jquery='private/jquery-1.11.3.tgz';
if (!existsSync(jquery)) run('curl.exe','--fail','--location','--silent','--show-error','https://registry.npmjs.org/jquery/-/jquery-1.11.3.tgz','--output',jquery);
assert.equal(sha(readFileSync(jquery)),'8ee0cd3980c3fcb21905e67d489245ee2d2f0111a6081a9c4c8a00a4a137968e');
function put(file,body) {
  mkdirSync(dirname(file),{recursive:true});
  if (existsSync(file)) assert(readFileSync(file).equals(Buffer.from(body)), 'Differs: '+file);
  else writeFileSync(file,body,{flag:'wx'});
}
const json = data => JSON.stringify(data,null,2)+'\n';
const config = (file,root,scenario) => put(file,json({format:'memory-lab-project/1',id:'T1',root,entry:root+'/demo.js',scenario}));
for (const [name,revision,root] of [['old',old,'../public/app'],['fixed',fixed,'fixed-app']]) {
  const base=join('private',root);
  put(join(base,'package.json'),json({private:true,type:'commonjs'}));
  const inputs=[];
  function source(file) {
    const data=git('show',revision+':'+file);
    inputs.push({file,sha256:sha(data)});
    return data.toString();
  }
  // DataTables build/include.sh js_require expands shared-scope fragments.
  // Preserve each original line and add a boundary comment. No transpilation.
  const main=source('js/DataTables.js').replace(/^[\t ]*require\('([\w.]+\.js)'\);$/gm,(_,file)=>{
    const path='js/'+file.split('.')[0]+'/'+file;
    return '// '+path+'\n'+source(path);
  });
  assert.equal(inputs.length,50);
  put(join(base,'DataTables.js'),main.replace("require( 'jquery' )","require( './jquery' )"));
  put(join(base,'license-mit.txt'),source('license-mit.txt'));
  for(const [file,out] of [['dist/jquery.js','jquery.js'],['MIT-LICENSE.txt','jquery-license.txt']]) {
    put(join(base,out),run('tar','-xOf',jquery,'package/'+file));
  }
  put('private/'+name+'.manifest.json',json({revision,inputs}));
  for(const file of ['demo.js','style.css']) put(join(base,file),readFileSync(join('private/host',file)));
  config('private/'+name+'.json',root,'judge.mjs');
}
for(const file of ['scenario.mjs','scenario.md']) put(join('public',file),readFileSync(join('private/host',file)));
config('public/project.json','app','scenario.mjs');
