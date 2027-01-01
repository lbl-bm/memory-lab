import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { hash } from '../src/config.mjs';

export const read=file=>JSON.parse(readFileSync(file));
export const save=(file,data)=>writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
export const ms=start=>Math.round(performance.now()-start);
export const root = resolve(import.meta.dirname, '..');
export const version = '1.1.0';
export const modes = ['baseline', 'heap', 'probe', 'combined'];
export const digest = file => hash(readFileSync(file));
export const portable = name => name.replaceAll('\\','/');
export const inside = (base, file) => {
  const path = resolve(base, file);
  assert.ok(path.startsWith(resolve(base) + sep), 'Expected a child path');
  return path;
};
export function directory(parent, prefix) {
  mkdirSync(parent, {recursive:true});
  return mkdtempSync(resolve(parent,prefix));
}

export function files(base) {
  return readdirSync(base, {recursive:true, withFileTypes:true}).filter(d=>!d.isDirectory()).map(d=>{
    const path=join(d.parentPath,d.name);
    assert.ok(lstatSync(path).isFile(),'Expected regular file');
    return portable(relative(base,path));
  }).sort();
}
export function fingerprint(paths) {
  // Git may check out the original sources with CRLF on Windows.
  // Only this text build ID is normalised. Runtime and receipt hashes use raw bytes.
  return hash(JSON.stringify(paths.toSorted().map(p=>[p,hash(readFileSync(join(root,p),'utf8').replaceAll('\r\n','\n'))])));
}

export function artifactHashes(dir) {
  return Object.fromEntries(files(dir).filter(f=>f!=='checksums.json').map(f=>[f,digest(join(dir,f))]));
}

let stamp;
export function buildInfo(refresh=false) {
  if (stamp && !refresh) return stamp;
  const paths=['package.json','pnpm-lock.yaml','experiments/exit-discovery/graph.mjs',
    'experiments/exit-discovery/review.mjs','tools/verify-repair.mjs','experiments/natural-repairs/records.d.ts'];
  for (const dir of ['src','toolbox','experiments/memlab-route']) {
    for (const name of files(join(root,dir))) if (name.endsWith('.mjs') || dir==='toolbox' && /\.(?:ts|js|json)$/.test(name)) paths.push(dir+'/'+name);
  }
  let commit=null;
  try { commit=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim(); }
  catch { /* The digest also works in a source archive. */ }
  stamp={name:'memory-lab-toolbox', version, digest:fingerprint(paths), commit, node:process.versions.node};
  return stamp;
}

export function parse(argv, names) {
  const values={};
  for (let i=0;i<argv.length;i+=2) {
    const flag=argv[i],key=flag.slice(2),value=argv[i+1];
    assert.ok(flag.startsWith('--') && names.includes(key) && !Object.hasOwn(values,key) &&
      value && !value.startsWith('--'),'Invalid, duplicate or missing option '+flag);
    values[key]=value;
  }
  return values;
}
