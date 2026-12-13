import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { digest } from '../../src/experiment/protocol.mjs';
import { project,limits } from './project.mjs';
import { trace } from './flow.mjs';

const here=n=>new URL(n,import.meta.url);
export const producerSha256=digest(['project.mjs','flow.mjs','packet.mjs','cli.mjs'].map(path=>
  [path,createHash('sha256').update(readFileSync(here(path))).digest('hex')]));

export function scan(input) {
  const deadline=Date.now()+limits.ms;
  const ctx=project(input);
  const records=trace(ctx,input.stage,deadline);
  const index={...ctx.info,typescript:ts.version,node:process.versions.node,
    opaqueImports:ctx.external,typeErrors:ctx.errors,records};
  const hints=records.filter(r=>r.reason!=='same-slot-release').map(r=>{
    const possible=r.status==='possible-escape';
    return {flow:r.flow.map(({column,...point})=>point),
      status:r.status,constraint:possible?input.stage.kind:'unknown',
      evidenceSha256:possible?digest(input.stage):null};
  });
  const projection={version:'memsafe-v1',inputSha256:digest(ctx.info),indexSha256:digest(index),
    producerSha256,limits,hints};
  return {version:'memsafe-handoff-1',projection,index};
}
