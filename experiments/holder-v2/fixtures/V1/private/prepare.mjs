import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { digest, read } from '../../../../toolbox/lib.mjs';

const here = import.meta.dirname;
const repo = join(here,'upstream');
const plan = read(join(here,'selection.json'));
const git = (...args) => execFileSync('git', ['-C',repo,...args],{encoding:'utf8',windowsHide:true}).trim();
const fixed = plan.order[0].fixed;
if (!existsSync(repo)) {
  execFileSync('git',['init','--bare',repo],{windowsHide:true});
  git('fetch','--no-tags','--depth=2',plan.repository,fixed+':refs/heads/pair');
}
const before = git('rev-parse',fixed+'^1');
assert.equal(before,'9ccad27a28926fc5dedebf2cba812fdbdbff53d4');
const builder = resolve('experiments/decision/vscode-addon/build.mjs');
const code = readFileSync(builder,'utf8').replace("join(tools, pkg.resolved","join(pkg.resolved.endsWith('/codicons-0.0.46-28.tgz') ? import.meta.dirname : tools, pkg.resolved").replace("join(tools, 'npm-cache')","join(out, 'npm-cache')").replace("../../../src/write-sites.mjs","../../../../src/write-sites.mjs");
assert.ok(code.includes("join(out, 'npm-cache')"));
writeFileSync(join(here,'build.mjs'),code);
for (const [arm,sha] of Object.entries({before,fixed})) {
  const root=join(here,sha.slice(0,10));
  const out=join(here,arm);
  mkdirSync(root,{recursive:true});
  mkdirSync(out,{recursive:true});
  if (!existsSync(join(root,'.exported'))) {
    const tar = join(here,arm+'.tar');
    git('archive','--format=tar','--output='+tar,sha,'src','.nvmrc','package.json','package-lock.json','build/package.json','build/package-lock.json','remote/web/package.json','remote/web/package-lock.json');
    execFileSync('tar.exe',['-xf',tar,'-C',root],{windowsHide:true});
    unlinkSync(tar);
    writeFileSync(join(root,'.exported'),sha);
  }
  const version = readFileSync(join(root,'.nvmrc'),'utf8').trim();
  const node=resolve('runs/oss-tools','node-v'+version+'-win-x64','node.exe');
  const data=JSON.parse(execFileSync(node,[join(here,'build.mjs'),root,repo,sha,out],{encoding:'utf8',windowsHide:true,timeout:180000}));
  const receipt={...data,sha,builder:digest(builder),appliedBuilder:digest(join(here,'build.mjs')),host:digest(join(here,'host.ts'))};
  writeFileSync(join(out,'receipt.json'),JSON.stringify(receipt,null,2));
  console.log(arm,sha,data.node,data.npm,data.esbuild,data.checked);
}

