import {mkdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join,relative} from 'node:path';
import {sha} from '../paired-lifecycle/collect.mjs';

export const json=async file=>JSON.parse(await readFile(file));
export const hash=x=>sha(JSON.stringify(x));
const archive=resolve('../memory-lab-action-attribution/configs/r14-engines');
const engines={r4:join(archive,'r4'),r14:join(archive,'r14'),guarded:resolve('.'),active:resolve('.'),ordinary:resolve('.'),plain:resolve('.'),r4plain:join(archive,'r4')};
export function objectTier(row){
 if(row.growthBasis==='paired-public-action')return ['paired'];
 return [row.growthBasis==='registered-listener-cohort'?'listener':'ordinary',row.consecutiveCloses,row.recentGrowth,row.growthBasis==='direct-holder'];
}
function tied(rows,id){
 const i=rows.findIndex(r=>r.id===id);if(i<0)return null;
 let lo=i,hi=i;while(lo>0&&rows[lo-1].tier===rows[i].tier)lo--;while(hi+1<rows.length&&rows[hi+1].tier===rows[i].tier)hi++;
 return [lo+1,hi+1];
}
export function metric(rows,id,truth){const tie=truth?tied(rows,id):null,k=[1,3,10];
 return {n:truth?1:0,tie,hits:k.map(n=>Number(Boolean(tie&&tie[1]<=n))),rr:tie?1/tie[1]:0,
  review:k.map(n=>rows.slice(0,n).filter(r=>!truth||r.id!==id).length)};}
export async function invoke(name,series,pair,out){
 await mkdir(out,{recursive:true});
 const args=[join(engines[name],'src/cli.mjs'),'candidates','--series',resolve(series),'--output',resolve(out)];
 if(!['r4plain','plain'].includes(name))args.push('--rank-retention');
 if(['r14','guarded','active'].includes(name))args.push(name==='active'?'--active-release':'--local-reference',resolve(pair));
 const t=performance.now(),run=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:90000});
 const ms=performance.now()-t;
 if(![0,2].includes(run.status))return {status:'cli-failed',code:run.status,ms,error:(run.stderr||run.stdout||run.error?.message||'').slice(0,2000),args};
 const c=JSON.parse(run.stdout),raw=await json(c.resultPath);return {status:'produced',code:run.status,ms,args,raw,
  file:relative(resolve('.'),c.resultPath).replaceAll('\\','/'),sha256:sha(await readFile(c.resultPath)),markdown:sha(await readFile(c.markdownPath))};
}
export function summarize(rec,targets,truth){
 const {raw,...disk}=rec;if(!raw)return disk;
 const r=raw.retentionRanking, p=raw.pairedWorkflow, a=raw.activeRelease;
 const objects=r.ranked.map(v=>({id:v.nodeId,tier:JSON.stringify(objectTier(v))})),ids=raw.groups.flatMap(g=>g.instances.map(x=>x.nodeId)).sort((x,y)=>x-y);
 const action=a?a.leads.map(x=>({id:x.usualReceiver,tier:'delivery'})):p?p.decisions.filter(x=>x.status==='scoped-path-contrast'&&x.selected).map(x=>({id:x.usualReceiver,tier:'local'})):null;
 const audit=a?.review??(p?.actionAttribution?[...p.transitions.map(x=>({kind:'path',receiver:x.usualReceiver,requiresReview:x.actionEvidence.requiresReview})),
   ...p.decisions.map(x=>({kind:'receiver',receiver:x.usualReceiver,requiresReview:x.actionEvidence.requiresReview}))]:p?[{kind:'pair',receiver:null,requiresReview:true}]:[]);
 const literal=raw.groups.flatMap(g=>g.instances.filter(o=>o.path?.path||o.path?.witnessPath).map(o=>o.nodeId));
 const by=(rows)=>rows===null?null:Object.fromEntries(Object.entries(truth).filter(([name])=>['physical','qualified','anomaly'].includes(name)).map(([name,n])=>[name,metric(rows,targets.focus,n)]));
 return {...disk,workerMs:raw.resources.elapsedMs,peakKiB:raw.resources.maxRssKiB,rankingHash:hash(r),selectionHash:hash(ids),groupCount:raw.groups.length,objectCount:ids.length,
  peakGroup:Math.max(0,...raw.groups.map(g=>g.instances.length)),focusSelected:ids.includes(targets.focus),peerSelected:ids.includes(targets.peer),objects:objects.map(v=>v.id),
  objectMetrics:by(objects),action:action?.map(v=>v.id)??null,actionMetrics:by(action),statusOfPair:p?.status??null,reason:a?.reason??p?.reason??null,
  attributed:a?.status??null,sinkVerified:!!a?.destination,anomalyAssessment:r.anomalyAssessment.status,expanded:{records:audit,all:audit.length,required:audit.filter(x=>x.requiresReview).length,
   requiredNonQualified:audit.filter(x=>x.requiresReview&&(!truth.qualified||x.receiver!==targets.focus)).length,requiredNonAnomaly:audit.filter(x=>x.requiresReview&&(!truth.anomaly||x.receiver!==targets.focus)).length,
   localLiteralPaths:literal.length,normalLiteralPaths:literal.filter(id=>!truth.anomaly||id!==targets.focus).length},
  work:raw.pairedEntry?.work??{literalEdges:raw.completeness.examinedEdges,totalGraphWork:raw.completeness.examinedEdges},ordinaryPreprocessing:raw.pairedEntry?.ordinaryPreprocessing??null,
  pathRows:p?.transitions.map(x=>({scope:x.scope,receiver:x.usualReceiver,handler:x.usualHandler,outcome:x.actionEvidence?.outcome??null,reason:x.reason,stable:!!x.usualSuffix,rows:x.usualStageEdges.map(v=>v.paths.length)}))??[],
  receiverRows:p?.decisions.map(x=>({id:x.usualReceiver,selected:x.selected,status:x.status,reason:x.reason}))??[],certifiedDelivery:a?.leads.map(l=>({id:l.usualReceiver,peer:l.peerReceiver,scope:l.scope,handler:l.handler,ref:l.referenceCounts,stages:l.usualStageEdges.length}))??[]};
}
