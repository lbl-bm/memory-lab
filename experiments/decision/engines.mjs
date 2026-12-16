// Neutral input adapter. No imports from the scoring directory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { file, hash, repo } from '../../src/experiment/io.mjs';
import { digest } from '../../src/experiment/protocol.mjs';
import { tools, inspect } from '../../src/experiment/tools.mjs';
import { assertPaired, heapFile, jobs, manifest as m } from './protocol.mjs';

// Keep public evidence compact. Hash property names too, so no strings
// from the inspected objects or host-specific paths go into the report.
function route(id, links) {
  assert.ok(Number.isSafeInteger(id) && id>0);
  for (const [i,[a,,b]] of links.entries()) {
    assert.ok(Number.isSafeInteger(a) && Number.isSafeInteger(b));
    assert.equal(b,links[i+1]?.[0] ?? id);
  }
  return { id, links:links.map(([a,k,b])=>[a,digest(k),b]) };
}

export function fromMeta(text) {
  const header = /------(\d+) clusters?------/.exec(text);
  if (!header) return null;
  const traces = text.split(/^--Similar leaks in this run: \d+--/m).slice(1);
  if (traces.length!==Number(header[1])) return null;
  const paths = [];
  for (const trace of traces) {
    const lines = trace.split('\n').filter(line=>/\) @\d+ \[/.test(line));
    if (!lines.length) return null;
    const ids = lines.map(s=>Number(/\) @(\d+) \[/.exec(s)[1]));
    const links = lines.slice(1).map((s,i)=>[ids[i],/^\s+--(.*?) \(\w+\)--->/.exec(s)?.[1] ?? null,ids[i+1]]);
    paths.push(route(ids.at(-1),links));
  }
  return paths;
}

function fromMemory(result, native) {
  return result.groups.flatMap(g=>g.instances.map(row=>{
    const edges = native ? (row.path.path ?? row.path.witnessPath)?.edges : row.edges;
    return route(row.nodeId,(edges ?? []).map(e=>native ? [e.source.id,e.nameOrIndex,e.target.id] : [e[0],e[2],e[3]]));
  }));
}

function verifyBytes(dir,inputs) {
  for (const p of inputs) {
    const path = heapFile(dir,p);
    assert.equal(statSync(path).size,p.bytes);
    assert.equal(hash(path),p.sha256,'Changed heap');
  }
}

function invoke(raw,work,context,job,indices,ms) {
  const dir = mkdtempSync(join(work,'worker-'));
  const consumed = indices.map(n=>context.heaps[n]);
  try {
    for (const p of consumed) copyFileSync(heapFile(raw,p),heapFile(dir,p));
    const paths = consumed.map(p=>heapFile(dir,p));
    const meta = job.arm==='A', native = job.arm==='B', name = native?'native':'memory';
    const report = { runId:context.session.epoch, artifacts:consumed.map((p,i)=>({...p,path:basename(paths[i])})) };
    const args = meta ? ['--expose-gc','--max-old-space-size=4096','--import',file('experiments/triplet/terminal.mjs'),
      file('node_modules/memlab/bin/memlab'),'find-leaks','--baseline',paths[0],'--target',paths[1],
      '--final',paths[2],'--work-dir',dir,...m.metaProfiles[job.mode]]
      : tools[name].args({folder:dir,report,inputs:consumed});
    const series = meta ? null : join(dir,native?'series.json':'triplet.json');
    const binding = series && hash(series);
    verifyBytes(dir,consumed);
    const start = performance.now();
    const child = spawnSync(process.execPath,args,{cwd:dir,timeout:ms,maxBuffer:m.budget.maxBuffer,
      env:{TZ:m.runtime.timezone,HOME:dir,NO_COLOR:'1'}});
    const elapsedMs = Math.ceil(performance.now()-start);
    verifyBytes(dir,consumed);
    if (series) assert.equal(hash(series),binding);
    const result = { consumed, command:['node', ...args.map(s=>s.replaceAll(dir,'$DIR').replaceAll(repo,'$REPO/'))],
      seriesSha256:binding, elapsedMs, exit:child.status, signal:child.signal,
      stdoutBytes:child.stdout?.length ?? null, stderrBytes:child.stderr?.length ?? null,
      inputBytes:consumed.reduce((n,h)=>n+h.bytes,0), paths:null, outputSha256:null, outputBytes:null };
    if (child.error || !(child.status===0 || native && child.status===2))
      return {...result, failure:child.error?.code ?? 'nonzero-exit'};
    const invocation = native ? JSON.parse(child.stdout) : null;
    const output = meta ? join(dir,'data/out/leaks.txt') : native ? invocation.resultPath : join(dir,'screen.json');
    const bytes = readFileSync(output);
    result.outputBytes = bytes.length;
    result.outputSha256 = hash(output);
    let pathsOut;
    if (meta) {
      pathsOut = fromMeta(bytes.toString());
      if (!pathsOut) return {...result,failure:'unparsed'};
      result.sampled = child.stderr.includes('Sampling trace');
    } else {
      const data = JSON.parse(bytes);
      const checked = inspect(name,{invocation,result:data},consumed);
      result.completion = checked.completion;
      pathsOut = fromMemory(data,native);
    }
    result.reported = pathsOut.length;
    result.paths = pathsOut.slice(0,m.budget.diagnosticEndpoints);
    return result;
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

export function analyze(raw,work,context) {
  const attempts = jobs(context.track).map(job=>{
    const item = {job,input:digest(context),handoff:null};
    if (job.unsupported) return {...item,status:'unsupported',calls:null};
    const calls = [];
    let remaining = context.budget.armMs;
    for (const indices of job.indices) {
      if (remaining<=0) return {...item,status:'failed',reason:'budget',calls};
      const call = invoke(raw,work,context,job,indices,remaining);
      calls.push(call);
      remaining -= call.elapsedMs;
      if (call.failure || remaining<0) return {...item,status:'failed',reason:call.failure ?? 'budget',calls};
    }
    return {...item,status:'recorded',calls};
  });
  assertPaired(context,attempts);
  return {context,attempts};
}
