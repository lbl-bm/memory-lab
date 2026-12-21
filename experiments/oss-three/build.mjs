import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {read,save,root,digest,inside} from '../../toolbox/lib.mjs';
import {base,fixtures,local,budget,key,old,here} from './lib.mjs';
import {change} from '../agent-blind/repair.mjs';

const raw=f=>readFileSync(f,'utf8');
const file=(name,s)=>writeFileSync(join(base,name),s,{flag:'wx'});
function stage(){
  mkdirSync(base);
  const priv=join(fixtures,'private');
  const host=raw(join(priv,'host.ts')).replaceAll('\r\n','\n')
    .replace(/^import \{ I(?:EditorGroups|History|Model)Service \} .*$/gm,'')
    .replace('const api =', "import { IInstantiationService } from './vs/platform/instantiation/common/instantiation.js';\nconst api =")
    .replace(/  const refs = .*?\n  api\.roots = .*?;\n/,
      "  const registry=new WeakRef(accessor.get(IInstantiationService));\n"+
      "  api.services=()=>{const result=new Map(); for(let layer=registry.deref();layer;layer=layer._parent) {\n"+
      "    for(const [id,value] of layer._services._entries)if(!result.has(String(id)))result.set(String(id),value);\n"+
      "  } return result;};\n")
    .replace(/^  api.current = .*$/m,'');
  assert(host.includes('api.services=')&&!/api\.(roots|current)|IHistoryService/.test(host));
  file('host.ts',host);
  const serve=raw(join(priv,'serve.mjs')).replaceAll('../../../../','../../')
    .replace("assert.ok(['before','fixed'].includes(arm));","assert.match(arm,/^[a-z0-9-]+$/);");
  file('serve.mjs',serve);
  const src=join(local,'build.mjs');
  assert.equal(digest(src),read(join(local,'before/receipt.json')).appliedBuilder);
  copyFileSync(join(local,'codicons-0.0.46-28.tgz'),join(base,'codicons-0.0.46-28.tgz'));
  const overlay=[
    "const edits=JSON.parse(readFileSync(join(out,'overlay.json'),'utf8'));",
    "const seen=new Set();",
    "const patch={name:'verified-overlay',setup(b){b.onLoad({filter:/\\.ts$/},args=>{",
    "  const f=relative(src,args.path).replaceAll('\\\\','/');",
    "  if(!Object.hasOwn(edits,f))return;",
    "  verify(args.path);seen.add(f);return {loader:'ts',contents:edits[f]};",
    "})}};"
  ].join('\n');
  const builder=raw(src).replace('const output = await build',overlay+'\nconst output = await build')
    .replace('plugins: [...instrumentation,','plugins: [patch,...instrumentation,')
    .replace('const [js, css]',"assert.equal(seen.size,Object.keys(edits).length);\nconst [js, css]");
  assert(builder.includes('plugins: [patch,') && builder.includes('const edits='));
  file('builder.mjs',builder);
}
export function build(arm,edits=[]) {
  assert.match(arm,/^[a-z0-9-]+$/);
  const start=performance.now();
  const sha=arm==='fixed'?key.fixed:key.before;
  const dir=join(local,sha.slice(0,10)),out=join(base,arm);
  const overlay=Object.create(null);
  for(const e of edits){
    assert(/^vs\/[\w./-]+\.ts$/.test(e.file)&&!e.file.includes('..'));
    const f=inside(old,e.file);
    overlay[e.file]=change(overlay[e.file]??raw(f).replaceAll('\r\n','\n'),e);
  }
  mkdirSync(out);
  save(join(out,'overlay.json'),overlay);
  const version=raw(join(dir,'.nvmrc')).trim();
  assert.equal(version,budget.ossNode);
  const node=resolve(root,'runs/oss-tools','node-v'+version+'-win-x64/node.exe');
  const data=JSON.parse(execFileSync(node,[join(base,'builder.mjs'),dir,join(local,'upstream'),sha,out],
    {cwd:root,encoding:'utf8',windowsHide:true,timeout:180000,maxBuffer:8*1024*1024}));
  const previous=read(join(local,arm==='fixed'?'fixed':'before','receipt.json'));
  assert.deepEqual(data.locks,previous.locks);
  assert.equal(data.node,version);assert.equal(data.npm,budget.npm);
  const receipt={...data,sha,host:digest(join(base,'host.ts')),builder:digest(join(base,'builder.mjs')),
    overlay:digest(join(out,'overlay.json')),ms:Math.round(performance.now()-start)};
  save(join(out,'receipt.json'),receipt);
  return receipt;
}
if(process.argv[1]===import.meta.filename){
  if(process.argv[2]==='stage') stage();
  for(const arm of process.argv[2]==='stage'?['before','fixed']:[process.argv[2]]){
    const r=build(arm);
    console.log(arm,r.node,r.npm,r.checked,r.hashes.js,r.ms);
  }
}
