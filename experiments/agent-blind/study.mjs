import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hash } from '../../src/config.mjs';
import { buildInfo, digest, inside, read, root } from '../../toolbox/lib.mjs';
import { prepare, project, runSession } from '../../toolbox/run.mjs';
import { verifySession } from '../../toolbox/review.mjs';

export const budget=read(join(import.meta.dirname,'budget.json'));
export const base=join(root,'runs/agent-blind-v1');
export const pub=q=>join(base,q,'public');
export const config=q=>join(pub(q),'project.json');
export const old=q=>project(config(q)).app.root;
export const text=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n');
export const checksum=data=>hash(JSON.stringify(data));
export const charge=(r,arm)=>arm==='A'?0:r.project.preparationMs+r.browserMs+
  r.heap.defaultMs+(arm==='B'?0:r.heap.queryMs);
export const valid=(id,pattern)=>{assert.match(id,pattern);return id;};
export const ticket=id=>join(base,'tickets',valid(id,/^[a-f\d]{12}$/));
export function sources(dir,prefix='') {
  const out=[];
  for (const ent of readdirSync(join(dir,prefix),{withFileTypes:true})) {
    if (ent.name.startsWith('.') || /^(node_modules|tests?|__tests__|spec|docs?|benchmarks?|coverage)$/i.test(ent.name)) continue;
    if (ent.isDirectory()) out.push(...sources(dir,prefix+ent.name+'/'));
    if (ent.isFile() && /\.(?:[cm]?[jt]sx?|vue|svelte|css|html)$/i.test(ent.name)
      && !/\.(?:test|spec|stories|d)\.[^.]+$/i.test(ent.name)) out.push(prefix+ent.name);
  }
  return out.sort();
}
export function seal(q) {
  const p=project(config(q));
  assert(p.app.root.startsWith(pub(q)));
  const files=sources(p.app.root);
  const docs=[config(q),p.scenario,join(pub(q),'brief.txt')];
  assert(docs.every(f=>lstatSync(f).isFile()));
  return {files,sha:checksum([...docs.map(digest),...files.map(f=>[f,digest(inside(p.app.root,f))])])};
}
export async function run(p,mode,parent,subject) {
  assert.equal(buildInfo().digest,budget.tool);
  assert.equal(process.versions.node,budget.node);
  const prepared=await prepare(p,['combined','probe'].includes(mode));
  if (subject) prepared.scenario={...prepared.scenario,subject};
  const {dir,report:r}=await runSession(prepared,mode,parent,budget.chrome);
  if (r.status!=='completed') throw Error([mode,r.stage,r.error,dir].join(' '));
  verifySession(dir);
  return {dir,r};
}
export function release(r,n) {
  assert.equal(r.peer,'checked');
  assert.equal(r.reopen,'checked');
  const ended=r.facts.filter(t=>t.role==='retired');
  return ended.length===3 && ended.every(t=>t.ended) && ended.filter(t=>t.alive).length===n &&
    r.facts.some(t=>t.role==='companion' && t.alive);
}
