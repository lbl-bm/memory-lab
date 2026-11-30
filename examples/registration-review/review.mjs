import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const id = n => Number.isSafeInteger(n) && n>0;
const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const tuple = (root, backend, type, capture, handler) => JSON.stringify([root,backend,type,capture,handler]);

function members(roots) {
  const map=new Map();
  for(const r of roots) for(const e of r.entries) {
    const token=tuple(r.rootId,r.backendNodeId,e.type,e.capture,e.handlerId);
    if(map.has(token)) throw Error('duplicate-registration');
    map.set(token,e);
  }
  return map;
}

export function verifiedRemovals(series, proof, controllerIds) {
  const missing = why => ({status:'unavailable', reason:why, removed:new Map()});
  if (!proof) return missing('no-observed-release-operation');
  const checkpoint=series.listenerInventory?.checkpoints?.at(-1);
  if(!checkpoint || checkpoint.phase!=='followup' || proof.version!==1 || proof.epochId!==series.identity?.epochId ||
    proof.phase!==checkpoint.phase || proof.cycle!==checkpoint.cycle || proof.snapshotSha256!==checkpoint.snapshotSha256 ||
    !eq(checkpoint.before,checkpoint.after)) return missing('release-checkpoint-mismatch');
  const steps=proof.checks;
  if(!Array.isArray(steps)||steps.length<1||steps.length>129) return missing('invalid-release-observations');
  const noop=steps[0];
  if(noop?.kind!=='no-op'||noop.controllerId!==null||!eq(noop.before,checkpoint.after)||!eq(noop.before,noop.after)) return missing('failed-no-op-control');
  const ownerList=rs=>rs.map(r=>[r.rootId,r.backendNodeId]);
  const removed=new Map(), used=new Set();
  try {
    let prior=noop.after;
    for(const step of steps.slice(1)) {
      if(step?.kind!=='AbortController.abort'||!id(step.controllerId)||used.has(step.controllerId)||!controllerIds.has(step.controllerId)||
        !eq(step.before,prior)||!eq(ownerList(step.before),ownerList(step.after))) return missing('unverified-or-discontinuous-release');
      const before=members(step.before), after=members(step.after);
      if([...after.keys()].some(k=>!before.has(k))) return missing('confounded-release-addition');
      for(const k of before.keys()) if(!after.has(k)) removed.set(k,step.controllerId);
      used.add(step.controllerId); prior=step.after;
    }
  } catch {return missing('invalid-registration-inventory');}
  return {status:'observed',reason:null,removed};
}

export function groupRetainedObjects(ranking, verified) {
  const groups=[], byScope=new Map();
  for(const row of ranking.ranked) {
    const r=row.observedPath?.registration;
    const action = ranking.listenerWitness?.status==='observed' && r && row.observations?.at(-1)===true
      ? verified.removed.get(tuple(r.rootId,r.backendNodeId,r.eventType,r.capture,r.originalHandlerId)) : undefined;
    const key=action===undefined ? null : JSON.stringify([action,r.rootId,r.backendNodeId,r.eventType,r.capture]);
    let group=key===null ? null : byScope.get(key);
    if(!group) {
      group={rank:groups.length+1, representativeId:row.nodeId, firstObjectRank:row.rank, releaseHandleId:action??null,
        unit:action===undefined?'individual-object':'observed-registration-release', reason:action===undefined?'no-joint-release-witness':'one-native-abort-removed-these-registrations',
        folded:0, children:[]};
      groups.push(group);
      if(key!==null) byScope.set(key,group);
    }
    group.children.push(row);
    group.folded=group.children.length-1;
  }
  return {unit:'initial review of a verified release action or one object',status:verified.status,reason:verified.reason,
    objectCount:ranking.ranked.length,groupCount:groups.length,folded:ranking.ranked.length-groups.length,
    authority:'Caller-collected post-followup intervention. A group describes one observed removal operation. Other retaining paths, release obligations and anomaly remain unresolved.',
    anomaly:ranking.anomalyAssessment.status, groups};
}

async function idsInHeap(series, seriesPath, proof) {
  if(!proof) return {ids:new Set()};
  const cp=series.points.at(-1);
  const bytes=await readFile(resolve(dirname(seriesPath),cp.path));
  if(createHash('sha256').update(bytes).digest('hex')!==proof.snapshotSha256)return {error:'followup-byte-mismatch'};
  const heap=JSON.parse(bytes),m=heap.snapshot.meta,n=m.node_fields;
  const t=n.indexOf('type'),name=n.indexOf('name'),ident=n.indexOf('id'),types=m.node_types[t],ids=new Set();
  for(let i=0;i<heap.nodes.length;i+=n.length) if(types[heap.nodes[i+t]]==='native' && heap.strings[heap.nodes[i+name]]==='AbortController') ids.add(heap.nodes[i+ident]);
  return {ids};
}
export async function review(seriesPath, reportPath, releasePath) {
  const read=async p=>JSON.parse(await readFile(p,'utf8'));
  const series=await read(seriesPath), report=await read(reportPath), proof=releasePath?await read(releasePath):null;
  if(resolve(report.input.seriesPath)!==resolve(seriesPath)) throw Error('Report and series do not match');
  const heap=await idsInHeap(series,seriesPath,proof);
  const evidence=heap.error?{status:'unavailable',reason:heap.error,removed:new Map()}:verifiedRemovals(series,proof,heap.ids);
  return groupRetainedObjects(report.retentionRanking,evidence);
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [series,report,out,proof]=process.argv.slice(2);
  if(!out) throw Error('Usage: node review.mjs SERIES R4_REPORT NEW_FILE [RELEASE_OBSERVATIONS]');
  await writeFile(out,JSON.stringify(await review(series,report,proof),null,2)+'\n',{flag:'wx'});
}
