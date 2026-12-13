import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read,hash } from '../../src/experiment/io.mjs';

export const local = path => fileURLToPath(new URL(path,import.meta.url));
export const config = read(local('manifest.json'));
export const name = (phase,cycle) => phase+'-'+cycle+'.heapsnapshot';
export function blob(path) {
  const raw=readFileSync(path);
  return createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
}
export function pins() {
  assert.equal(blob(local('upstream/ybinding.ts')),config.sharedBlob);
  for (const v of config.variants) assert.equal(blob(local('upstream/'+v.name+'.ts')),v.pluginBlob);
  return Object.fromEntries(['manifest.json','PLAN.md','pnpm-lock.yaml','pnpm-workspace.yaml'].map(p=>[p,hash(local(p))]));
}
export async function build(dir,variant) {
  pins();
  assert.equal(process.versions.node,config.runtime.node);
  for (const [pkg,version] of Object.entries(config.runtime.dependencies))
    assert.equal(read(local('node_modules/'+pkg+'/package.json')).version,version);
  const {buildSync}=await import('esbuild');
  copyFileSync(local('upstream/'+variant.name+'.ts'),join(dir,'yundomanager.ts'));
  copyFileSync(local('upstream/ybinding.ts'),join(dir,'ybinding.ts'));
  const outfile=join(dir,'component.mjs');
  buildSync({absWorkingDir:dir,stdin:{resolveDir:dir,contents:[
    'export { ybinding, ySyncFacet } from "./ybinding"',
    'export { yUndoManager } from "./yundomanager"',
    'export { EditorView } from "@codemirror/view"',
    'export { Doc, UndoManager } from "yjs"'
  ].join('\n')},platform:'node',bundle:true,format:'esm',target:'node24',outfile,
  banner:{js:'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);'},
  nodePaths:[local('node_modules')]});
  return hash(outfile);
}
