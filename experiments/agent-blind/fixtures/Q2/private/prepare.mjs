// Run with node.exe from any directory. An existing pinned cache is sufficient offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const base = resolve(import.meta.dirname, '..');
const read = name => readFileSync(join(base, name));
const put = (name, bytes) => {
  const dest = join(base, name);
  if (existsSync(dest)) {
    assert.deepEqual(read(name), Buffer.from(bytes), 'Existing file differs: ' + name);
    return;
  }
  mkdirSync(dirname(dest), {recursive:true});
  writeFileSync(dest, bytes, {flag:'wx'});
};
const json = (name, data) => put(name, JSON.stringify(data, null, 2) + '\n');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (cmd, ...args) => execFileSync(cmd, args, {cwd:base, maxBuffer:8*1024*1024});
const git = (...args) => run('git', '--git-dir=private/source.git', ...args);
const text = (...args) => git(...args).toString().trim();
const url = 'https://github.com/flatpickr/flatpickr.git';
const fixed = '656ba00138680daa11296c9a8b3cccb430459c57';
const old = 'ac9b752381102118cf4f44b5353fe30811b56209';
assert.equal(hash(read('private/selection.json')), '58be54d65d76ed8d241eff6ae68780c48a93dc699333edfb31bc8bae8fa37ab5');
if (!existsSync(join(base, 'private/source.git/HEAD'))) run('git', 'init', '--bare', 'private/source.git');
if (!existsSync(join(base, 'private/source.git/refs/heads/pair'))) {
  git('fetch', '--depth=2', '--no-tags', url, fixed+':refs/heads/pair');
}
assert.equal(text('rev-parse', fixed+'^1'), old);
assert.equal(text('diff', '--name-only', old, fixed), 'src/index.ts');
const cssURL = 'https://registry.npmjs.org/flatpickr/-/flatpickr-4.6.9.tgz';
const integrity = 'sha512-F0azNNi8foVWKSF+8X+ZJzz8r9sE1G4hl06RyceIaLvyltKvDl6vqk9Lm/6AUUCi5HWaIjiUbk7UpeE/fOXOpw==';
const pkg = 'private/flatpickr-4.6.9.tgz';
if (!existsSync(join(base, pkg))) {
  const response = await fetch(cssURL);
  assert(response.ok);
  put(pkg, Buffer.from(await response.arrayBuffer()));
}
assert.equal('sha512-'+createHash('sha512').update(read(pkg)).digest('base64'), integrity);
const css = run('tar.exe', '-xOf', pkg, 'package/dist/flatpickr.css');
const config = (root, scenario) => ({
  format:'memory-lab-project/1', id:'Q2', root, entry:root+'/demo.js', scenario,
});
const sources = {};
for (const [name, commit, root] of [['old',old,'public/app'],['fixed',fixed,'private/fixed']]) {
  const files = {};
  const rows = text('ls-tree','-r',commit,'--','src','LICENSE.md').split('\n');
  assert.equal(rows.length, 98);
  for (const row of rows) {
    const [,blob,path] = /^100644 blob ([a-f0-9]{40})\t((?:src\/[\w./-]+)|LICENSE\.md)$/.exec(row);
    assert(!path.includes('..'));
    const data = git('cat-file','blob',blob);
    put(root+'/'+path, data);
    files[path] = {blob, sha256:hash(data)};
  }
  put(root+'/calendar.css', css);
  for (const file of ['demo.js','demo.css']) put(root+'/'+file, read('private/fixture/'+file));
  sources[name] = {commit, tree:text('rev-parse',commit+'^{tree}'), files};
}
for (const file of ['scenario.mjs','brief.txt']) put('public/'+file,read('private/fixture/'+file));
json('public/project.json', config('app','scenario.mjs'));
json('private/old.json', config('../public/app','judge.mjs'));
json('private/fixed.json', config('fixed','judge.mjs'));
json('private/sources.lock.json', {
  url, sources, style:{cssURL,integrity,path:'package/dist/flatpickr.css',sha256:hash(css)},
  fixtures:Object.fromEntries(['public/app/demo.js','public/app/demo.css','public/brief.txt','public/scenario.mjs','private/judge.mjs'].map(f=>[f,hash(read(f))])),
});
