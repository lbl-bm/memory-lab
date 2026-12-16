// Custodian only. No Git history, package scripts or scoring material in UI packets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join,resolve,relative } from 'node:path';
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs';

export function material(cache,side,dir,exportFiles=false) {
  const repo=join(cache,'inputs.git');
  const {material:m}=JSON.parse(readFileSync(join(cache,'private/key.json')));
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{windowsHide:true});
  const rev=ref=>git('rev-parse',ref).toString().trim();
  assert.equal(rev(m.fixed+'^1'),m.old);
  assert.ok(['old','fixed'].includes(side));
  const sha=m[side];
  assert.match(sha,/^[0-9a-f]{40}$/);
  const paths=[...m.sourcePaths,m.style,'LICENSE'].sort();
  if (exportFiles) mkdirSync(dir);
  for (const path of paths) {
    assert.match(path,/^(src\/(parts\/)?\w+\.js|dist\/tagify\.css|LICENSE)$/);
    const file=join(dir,path);
    const oid=rev(sha+':'+path);
    if (exportFiles) {
      mkdirSync(resolve(file,'..'),{recursive:true});
      writeFileSync(file,git('cat-file','blob',oid),{flag:'wx'});
    }
    const bytes=readFileSync(file);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),oid,path);
  }
  const files=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(x=>!x.isDirectory()).map(x=>{
    assert.ok(x.isFile());
    return relative(dir,join(x.parentPath,x.name)).replaceAll('\\','/');
  }).sort();
  assert.deepEqual(files,paths);
  return {sha,tree:rev(sha+'^{tree}'),files:files.length};
}

if (process.argv[1]===import.meta.filename) {
  const [cache,side,dir]=process.argv.slice(2);
  console.log(material(cache,side,dir,true));
}
