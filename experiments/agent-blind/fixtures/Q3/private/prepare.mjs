import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, constants } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const priv = import.meta.dirname;
const root = resolve(priv, '..');
const remote = 'https://github.com/tabulator-tables/tabulator.git';
const repo = resolve(priv, 'source.git');
const old = '000373b7bd2e9254417d8a935eb28689d5e8a250';
const fixed = 'd240a35c67d9f93cdeff6fc7f0ade10112d93e84';
const git = (...args) => execFileSync('git', ['-C', repo, ...args], {encoding: 'utf8'}).trim();
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const paths = ['LICENSE', 'src/js', 'dist/css/tabulator.css'];

if (!existsSync(repo)) execFileSync('git', ['init', '--bare', repo]);
if (!existsSync(resolve(repo, 'FETCH_HEAD'))) {
  git('fetch', '--depth=2', '--no-tags', remote, fixed);
}
assert.equal(git('show','-s','--format=%P',fixed), old);
const changed = git('diff','--name-only',old,fixed,'--',...paths);
assert.equal(changed, 'src/js/modules/DataTree/DataTree.js');
const manifest = {remote, old, fixed, changed, versions:{}};
for (const [name,sha,subdir] of [['old',old,'public/app'],['fixed',fixed,'private/fixed']]) {
  const app = resolve(root,subdir);
  const folder = resolve(app,'tabulator');
  if (!existsSync(folder)) {
    mkdirSync(folder,{recursive:true});
    const archive = execFileSync('git',['-C',repo,'-c','core.autocrlf=false','archive','--format=tar',sha,'--',...paths],{maxBuffer:8*1024*1024});
    execFileSync('tar',['-xf','-','-C',folder],{input:archive});
  }
  const files = {};
  for (const entry of git('ls-tree','-r',sha,'--',...paths).split('\n')) {
    const [,oid,path] = /^100644 blob ([\da-f]{40})\t(.+)$/.exec(entry);
    const bytes = readFileSync(resolve(folder,path));
    const blob = createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    assert.equal(blob,oid,'Git object mismatch for '+subdir+'/'+path);
    files[path] = {oid,sha256:sha256(bytes)};
  }
  const tree = git('rev-parse',sha+'^{tree}');
  manifest.versions[name] = {sha,tree,subdir,files};
  if (name === 'fixed') {
    for (const file of ['demo.js','style.css']) {
      const source = resolve(root,'public/app',file), dest = resolve(app,file);
      if (!existsSync(dest)) copyFileSync(source,dest,constants.COPYFILE_EXCL);
      assert.deepEqual(readFileSync(source),readFileSync(dest));
    }
  }
}
writeFileSync(resolve(priv,'versions.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({old,fixed,changed,verifiedFiles:Object.keys(manifest.versions.old.files).length}));
