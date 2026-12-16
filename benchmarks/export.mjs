// Post-processing only. Never reads heaps, performs a browser run or changes a score.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {verifyBatch} from './frontend-v1/batch.mjs';
import {load} from '../experiments/memlab-route/receipts.mjs';
import {digest,read,root,save} from '../toolbox/lib.mjs';

const validDigest=s=>/^[a-f0-9]{64}$/.test(s);
function source(site) {
  assert(site && validDigest(site.sourceHash) && Number.isSafeInteger(site.line) && Number.isSafeInteger(site.column));
  assert(/^[a-zA-Z0-9_][\w./-]*$/.test(site.file) && !site.file.includes('..'));
  return {file:site.file,line:site.line,column:site.column,sha256:site.sourceHash};
}

function meter(probe) {
  if (!probe) return {};
  const {counts,report}=probe;
  const used=probe.used??probe.budget.used;
  const drops=layer=>Object.values(counts).flatMap(p=>Object.values(p[layer]??{}))
    .reduce((n,c)=>n+c.dropped,0);
  return {nativeResources:report.resources,resourceDrops:drops('resources'),eventDrops:drops('events'),
    resources:used.resources,events:used.events,identitiesUpperBound:used.identitiesUpperBound};
}

// Only public benchmark metadata, scalar measurements and relative source positions.
// No local paths, selectors, object names, labels, browser arguments, stacks or heap strings.
export function publication(dir) {
  const audit=verifyBatch(dir);
  const file=join(dir,'result.json'),input=read(file);
  const {tool,dataset,datasetDigest,suite,kind,started,finished,runtime,status,scope,verifiedSessions,
    paired,unresolved,snapshots,snapshotBytes}=input;
  assert.equal(dataset,'frontend-v1');
  assert.equal(kind,'known-calibration');
  assert(validDigest(tool.digest) && validDigest(datasetDigest));
  assert(tool.commit===null || /^[a-f0-9]{40}$/.test(tool.commit));
  const cases=[],locations=new Map();
  const columns=['id','side','mode','rep','subjects','retained','peerAlive','peerBehavior','reopen',
    'defaultEndpoint','defaultOnPath','observedPaths','joined','domLeads','blamedControls','blamedReleased',
    'browserMs','evidenceMs','shots','snapshotBytes','nativeResources','resourceDrops','eventDrops',
    'resources','events','identitiesUpperBound'];
  const lines=[columns.join('\t')+'\ttopSites'];
  const add=g=>{
    const entry={write:source(g.write),holder:source(g.holder),distinct:new Set(g.instances).size};
    const key=JSON.stringify(entry);
    if (!locations.has(key)) locations.set(key,{key:'s'+(locations.size+1),...entry});
    return locations.get(key).key;
  };
  for (const c of input.cases) {
    if (c.status==='incomplete') {
      cases.push({id:c.id,status:c.status,gate:false});
      continue;
    }
    const {versions:{old,fixed},...fields}=c;
    for (const rev of [old,fixed]) assert(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(rev));
    const {rows,folder}=read(join(dir,c.id,'evidence.json'));
    const legacy=folder?load(join(root,folder),[c.id]):null;
    for (const [i,row] of rows.entries()) {
      const probe=legacy?legacy[i].probe:read(join(dir,c.id,row.receipt)).probe;
      assert.equal(!!probe,row.top!==null);
      const record={...row,...meter(probe)};
      const values=columns.map(k=>record[k]??'-');
      assert(values.every(v=>/^(?:\w+|-)$/.test(String(v))));
      // '-' means the probe was off. An empty ranking is different.
      lines.push([...values,row.top===null?'-':row.top.map(add).join(',')||'none'].join('\t'));
    }
    cases.push({...fields,versions:{old,fixed},evidenceSha256:input.checksums[c.id]});
  }
  assert.equal(lines.length-1,verifiedSessions);
  return {summary:{format:'memory-lab-publication/1',tool:{version:tool.version,digest:tool.digest,commit:tool.commit},
    dataset,datasetDigest,suite,kind,started,finished,runtime,status,scope,verifiedSessions,paired,unresolved,
    snapshots,snapshotBytes,verified:audit.verified,originalSha256:digest(file),cases,sites:[...locations.values()]},
    sessions:lines.join('\n')+'\n'};
}

if (process.argv[1]===import.meta.filename) {
  const [dir,to,...other]=process.argv.slice(2);
  if (!dir || !to || other.length) throw Error('Usage: node benchmarks/export.mjs <batch-dir> <new-dir>');
  const {summary,sessions}=publication(resolve(dir));
  mkdirSync(to);
  const table=join(to,'sessions.tsv');
  writeFileSync(table,sessions,{flag:'wx'});
  save(join(to,'result.json'),{...summary,tableSha256:digest(table)});
  console.log(JSON.stringify({status:summary.status,verifiedSessions:summary.verifiedSessions,directory:resolve(to)}));
  process.exitCode=({failed:1,incomplete:2})[summary.status]??0;
}
