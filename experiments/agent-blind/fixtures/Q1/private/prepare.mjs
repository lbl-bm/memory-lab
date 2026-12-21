// Run node private/prepare.mjs in Q1. Reuses the local Git object store when present.
// Creates missing files and refuses to overwrite differences. No package scripts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

process.chdir(join(import.meta.dirname, '..'));
const lock = JSON.parse(readFileSync('private/lock.json', 'utf8'));
const sha = b => createHash('sha256').update(b).digest('hex');
assert.equal(sha(readFileSync('private/selection.json')), lock.selection);
const gitDir = 'private/upstream.git';
const git = (...args) => execFileSync('git', ['-C', gitDir, ...args], {windowsHide:true, maxBuffer:8*1024*1024});
const readGit = (...args) => git(...args).toString().trim();
if (!existsSync(gitDir)) {
  execFileSync('git', ['init','-q','--bare',gitDir], {windowsHide:true});
  git('fetch','--no-tags','--depth=2',lock.url,lock.fixed.commit);
}
assert.equal(readGit('rev-list','--parents','-n1',lock.fixed.commit), lock.fixed.commit+' '+lock.old.commit);
function put(file, body) {
  mkdirSync(dirname(file), {recursive:true});
  if (existsSync(file)) assert(readFileSync(file).equals(body), 'File differs: '+file);
  else writeFileSync(file, body, {flag:'wx'});
}
function config(path, root, scenario) {
  const entry = root+'/demo.js';
  const obj = {format:'memory-lab-project/1', id:'Q1', root, entry, scenario};
  put(path, Buffer.from(JSON.stringify(obj,null,2)+'\n'));
}
for (const [ref,root] of [['old','public/app'],['fixed','private/fixed-app']]) {
  const {commit,src} = lock[ref];
  assert.equal(readGit('rev-parse', commit+':src'), src);
  assert.equal(readGit('rev-parse', commit+':LICENSE'), lock.license);
  const entries = readGit('ls-tree','-r',commit,'src','LICENSE').split('\n');
  const files = [];
  for (const entry of entries) {
    const [,id,path] = entry.match(/^100644 blob ([a-f0-9]{40})\t(LICENSE|src\/[A-Za-z0-9_./-]+\.ts)$/);
    assert(!path.includes('..'));
    const data = git('cat-file','blob',id);
    const blob = createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
    assert.equal(blob,id);
    put(join(root,path),data);
    files.push({path,blob,sha256:sha(data)});
  }
  put('private/'+ref+'.manifest.json',Buffer.from(JSON.stringify(files,null,2)+'\n'));
  const paths = readdirSync(join(root,'src'),{recursive:true,withFileTypes:true}).filter(f=>!f.isDirectory());
  assert.equal(paths.length, files.length-1);
  for (const file of ['demo.js','style.css']) put(join(root,file),readFileSync('private/host/'+file));
  config('private/'+ref+'.json',ref==='old'?'../public/app':'fixed-app','judge.mjs');
  console.log(ref, files.length-1, 'source files verified');
}
for (const file of ['brief.txt','scenario.mjs']) put('public/'+file,readFileSync('private/host/'+file));
config('public/project.json','app','scenario.mjs');
