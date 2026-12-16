// Custodian only. Export a pinned UI tree without its repository, tests or key.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, resolve, relative } from 'node:path';
import { readFileSync, readdirSync, mkdirSync, unlinkSync } from 'node:fs';

export function verifyTree(repo, sha, dir, extract = false) {
  assert.match(sha,/^[0-9a-f]{40}$/);
  const git = (...args) => execFileSync('git', ['-C',repo,'-c','core.autocrlf=false',...args],
    {windowsHide:true,encoding:'utf8'}).trim();
  const paths = ['src', 'lib/codemirror.css', 'LICENSE'];
  if (extract) {
    mkdirSync(dir);
    const tar = join(dir,'input.tar');
    git('archive','--format=tar','-o',tar,sha,'--',...paths);
    try { execFileSync('tar.exe',['-xf',tar,'-C',dir],{windowsHide:true}); }
    finally { unlinkSync(tar); }
  }
  const entries = [];
  for (const line of git('ls-tree','-r',sha,'--',...paths).split('\n')) {
    const [meta,path] = line.split('\t');
    assert.match(meta,/^100[67][45][45] blob [a-f0-9]{40}$/);
    const bytes = readFileSync(resolve(dir,path));
    const actual = createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    assert.equal(actual,meta.split(' ')[2],path);
    entries.push(path);
  }
  const found = readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>!f.isDirectory()).map(f=>{
    assert.ok(f.isFile());
    return relative(dir,join(f.parentPath,f.name)).replaceAll('\\','/');
  });
  assert.deepEqual(found.sort(),entries.sort());
  return {sha, tree:git('rev-parse',sha+'^{tree}'), files:entries.length};
}

if (process.argv[1] === import.meta.filename) {
  const [cache] = process.argv.slice(2);
  const repo = resolve(cache,'inputs.git');
  const {material} = JSON.parse(readFileSync(join(cache,'private/key.json')));
  const parent = execFileSync('git',['-C',repo,'rev-parse',material.fixed+'^1'],{encoding:'utf8'}).trim();
  assert.equal(parent,material.old);
  for (const side of ['old','fixed']) console.log(verifyTree(repo,material[side],resolve(cache,side),true));
}
