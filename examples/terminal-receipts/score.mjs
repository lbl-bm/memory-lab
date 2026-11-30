import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,readdir} from 'node:fs/promises';
import {join,resolve,dirname,relative} from 'node:path';
import {performance} from 'node:perf_hooks';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {score as oldScore} from '../paired-lifecycle/score.mjs';
export const json=async f=>JSON.parse(await readFile(f));
const r16=resolve('../memory-lab-aba-ownership'),arch=resolve('../memory-lab-action-attribution/configs/r14-engines');
export const engines={r4:join(arch,'r4'),r14:join(arch,'r14'),r15:resolve('../memory-lab-observation-capability'),r16,r17:resolve('.')};
function tier(r){if(r.growthBasis==='completed-scoped-use')return 'verified-terminal';if(r.growthBasis==='paired-public-action')return 'paired';
  return [r.growthBasis==='registered-listener-cohort',r.consecutiveCloses,r.recentGrowth,r.growthBasis==='direct-holder'].join('/');}
export function grade(raw,o){
  const rank=raw.retentionRanking,ref=oldScore({report:raw},o.labels,o.positive,o.presence),targets=ref.targets.map(t=>{
    const found=rank.ranked.find(x=>x.nodeId===t.id);const ties=found?rank.ranked.filter(x=>tier(x)===tier(found)):[];return {...t,tie:ties.length?[ties[0].rank,ties.at(-1).rank]:null};});
  const pos=targets.filter(t=>t.positive),known=new Set(pos.map(t=>t.id)),all=raw.groups.flatMap(g=>g.instances),lit=all.filter(x=>x.path?.path||x.path?.witnessPath);
  const metrics={positive:pos.length,selected:pos.filter(t=>t.selected).length,rr:pos.reduce((v,t)=>v+(t.tie?1/t.tie[1]:0),0),hits:{},review:{}};
  for(const k of [1,3,10]){metrics.hits[k]=pos.filter(t=>t.tie&&t.tie[1]<=k).length;metrics.review[k]=rank.ranked.slice(0,k).filter(x=>!known.has(x.nodeId)).length;}
  const t=raw.terminalReceipts;
  // Count each distinct root/member/receiver chain and its independent scope binding.
  // Repetitions are retained separately. A competing incoming edge is another path.
  // Unresolved and affirmative audit rows remain visible even when the queue is empty.
  const unique=new Map();let rawPaths=0;
  for(const s of t?.stages??[]){for(const m of s.matches??[]){for(const tail of [m.receiver,m.scope]){
    unique.set(JSON.stringify([m.owner,tail]),m.owner.to);rawPaths++;}}
    for(const e of s.incoming?.other??[]){const target=s.matches[0]?.owner.to;unique.set(JSON.stringify([e,target]),target);rawPaths++;}}
  const allPathTargets=[...unique.values()],extraNormal=allPathTargets.filter(id=>!known.has(id)).length;
  const automatic=t&&['standby-observed','exclusive-retirement-not-granted','subsequent-demand-observed','released-at-all-post-checkpoints'].includes(t.reason);
  return {targets,metrics,order:ref.order,rankingHash:ref.rankingHash,selectionHash:ref.selectionHash,groups:raw.groups.length,objects:all.length,largestGroup:Math.max(0,...raw.groups.map(g=>g.instances.length)),
    literalPaths:lit.length,literalNonTarget:lit.filter(x=>!known.has(x.nodeId)).length,anomaly:ref.anomaly,literalEdges:raw.completeness.examinedEdges,scope:rank.scope,
    proof:t??null,abaReason:raw.abaOwnership?.reason??null,pairReason:raw.pairedWorkflow?.reason??null,
    expansion:{rawCheckpointPaths:rawPaths,distinctEvidencePaths:unique.size,nonTargetEvidencePaths:extraNormal,
    positiveEvidencePaths:unique.size-extraNormal,unresolvedDecision:t&&t.status==='unknown'&&!automatic?1:0,automaticAuditRows:automatic?1:0,
    totalIncludingAllAudit:t?unique.size+(t.added?0:1):0,normalPathsForRankedEntries:t?.added&&!known.has(t.added)?unique.size:0}};
}
export async function call(method,series,out,o,opts={}){
  await mkdir(out,{recursive:true});const engine=engines[method],argv=[join(engine,'src/cli.mjs'),'candidates','--series',series,'--rank-retention','--output',out];
  if(method==='r16'&&!opts.plain)argv.push('--aba-ownership');if(method==='r17'&&!opts.plain){argv.push('--terminal-receipts');if(opts.conditional)argv.push('--terminal-scope-diagnostic');}if(opts.pair)argv.push('--local-reference',opts.pair);
  const start=performance.now(),p=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true,timeout:90000,...(opts.env?{env:opts.env}:{})}),ms=Math.round(performance.now()-start);
  if(![0,2].includes(p.status))return {status:'cli-failure',code:p.status,ms,error:p.stdout||p.stderr||p.error?.message,argv};
  const control=JSON.parse(p.stdout),raw=await json(control.resultPath);
  if(!Array.isArray(raw.retentionRanking?.ranked)||!raw.groups)return {status:'missing-ranking',ms,argv,reason:raw.retentionRanking?.reason??raw.error?.code,reportedStatus:raw.retentionRanking?.status,result:relative(resolve('.'),control.resultPath).replaceAll('\\','/')};
  return {status:'produced',code:p.status,ms,workerMs:raw.resources.elapsedMs,peakKiB:raw.resources.maxRssKiB,argv,
    result:relative(resolve('.'),control.resultPath).replaceAll('\\','/'),...grade(raw,o)};
}
export async function independentOracle(dir,files){
  const o=await json(join(dir,'oracle.json')),f=Object.keys(files).find(k=>k.startsWith('followup-')&&k.endsWith('.heapsnapshot'));
  const b=await readFile(join(dir,f));assert.equal(sha(b),files[f]);const h=JSON.parse(b),nf=h.snapshot.meta.node_fields,at=nf.indexOf('id'),labels=new Set(o.labels),seen=new Set();
  for(let j=at;j<h.nodes.length;j+=nf.length)if(labels.has(h.nodes[j]))seen.add(h.nodes[j]);
  return {...o,presence:o.labels.map(x=>seen.has(x)),oracleDecodeBytes:b.length,oracleDecodeRecords:h.snapshot.node_count+h.snapshot.edge_count};
}
