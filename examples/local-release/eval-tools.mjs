import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {join,resolve,relative,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {score,digest,hash} from '../paired-lifecycle/score.mjs';
export {score,digest,hash};
export const root=fileURLToPath(new URL('../../',import.meta.url)),home=fileURLToPath(new URL('./',import.meta.url));
export const json=async p=>JSON.parse(await readFile(p,'utf8')),save=(p,x)=>writeFile(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
export const plan=await json(join(home,'plan.json')),refs={r4:plan.r4,r11:plan.r11,r12:plan.base,r13:'9cf2f06cab1585e04e15aa15286bb9a312daeaf4'};
export async function archive(out){
 await mkdir(out);for(const [m,ref] of Object.entries(refs)){
  const dest=join(out,m);await mkdir(dest);const a=spawnSync('git',['archive','--format=tar',ref,'--','src','package.json'],{cwd:root,windowsHide:true,maxBuffer:16*1024**2});
  assert.equal(a.status,0,String(a.stderr));assert.equal(spawnSync('tar',['-xf','-','-C',dest],{input:a.stdout,windowsHide:true}).status,0);
 }await save(join(out,'refs.json'),refs);
}
export async function verifyFiles(path,files){for(const [file,expected] of Object.entries(files))assert.equal(digest(await readFile(join(path,file))),expected,file);}
export async function invoke(engines,method,series,pair,out,ranked=true){
 const [version,flag]=({r4:['r4'],r11:['r11','--paired-workflow'],strict12:['r12','--paired-entry'],diagnostic12:['r12','--entry-ablation'],local13:['r13','--local-reference']})[method];
 const argv=[resolve(engines,version,'src/cli.mjs'),'candidates',...(ranked?['--rank-retention']:[]),'--series',series,'--output',out];
 if(pair&&flag)argv.push(flag,pair);
 const start=performance.now(),run=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true,timeout:125000,maxBuffer:10*1024**2});const ms=Math.round(performance.now()-start);
 await save(out+'-invocation.json',{argv,node:process.execPath,ms,exit:run.status,error:run.error?.message});
 if(![0,2].includes(run.status))return {status:'process-failed',exit:run.status,ms,error:run.error?.message??run.stderr};
 try{const a=JSON.parse(run.stdout);return {report:await json(a.resultPath),markdownHash:digest(await readFile(a.markdownPath)),exit:run.status,status:'produced',ms};}
 catch(e){return {status:'no-output',exit:run.status,ms,error:e.message};}
}
export function measured(run,labels,positive,presence){
 const s=score(run,labels,positive,presence);if(!run.report)return s;
 const r=run.report,p=r.pairedWorkflow,t=new Set(labels.filter((_,i)=>positive[i])),traces=p?.transitions??[],decisions=p?.decisions??[];
 const nonPaths=traces.filter(v=>!t.has(v.usualReceiver)),nonDecisions=decisions.filter(v=>!t.has(v.usualReceiver));
 return {...s,entry:r.pairedEntry??null,maxPerFamily:Math.max(0,...r.groups.map(g=>g.instances.length)),
  optional:{available:p?.status==='compared',paths:traces.length,receivers:decisions.length,nonTargetPaths:nonPaths.length,nonTargetReceivers:nonDecisions.length,
   unresolvedPathRows:nonPaths.filter(v=>v.usualReceiver==null).length,distinctNonTargetReceivers:new Set([...nonPaths,...nonDecisions].map(v=>v.usualReceiver).filter(x=>x!=null)).size}};
}
export const priorRoot=resolve(root,'../memory-lab-paired-entry'),r11root=resolve(root,'../memory-lab-paired-lifecycle/runs/locked');
export const legacyFolder=(rep,id)=>id==='S3'?join(r11root,'r11-confirm-'+rep,id):join(priorRoot,'runs','r12-'+rep,id);
export async function archiveReferenceControl(dir,rep,id,rec,label){
 const source=legacyFolder(rep,id),set=dirname(source),manifest=await json(join(set,'freeze.json')),before=manifest.cases.find(r=>r.id===id);
 await verifyFiles(join(source,'reference'),before.arms.reference.files);
 const sharedRoot=join(dir,'legacy-reference-'+label);await mkdir(sharedRoot);
 const files=before.arms.reference.files;
 // Old reference bytes only for archived R11/R12 comparators. The R13 CLI never receives this descriptor or directory.
 for(const f of Object.keys(files).filter(k=>k!=='oracle.json'))await copyFile(join(source,'reference',f),join(sharedRoot,f));
 const usual=(await json(join(dir,'pair.json'))).arms.usual;
 const spec={version:1,operation:(await json(join(source,'pair.json'))).operation,arms:{
  usual:{series:usual.series,seriesSha256:usual.seriesSha256,protocol:usual.protocol,protocolSha256:usual.protocolSha256},
  reference:{series:relative(dir,join(sharedRoot,'series.json')).replaceAll('\\','/'),seriesSha256:files['series.json'],
   protocol:relative(dir,join(sharedRoot,'protocol.json')).replaceAll('\\','/'),protocolSha256:files['protocol.json']}}};
 const dst=join(dir,'legacy-control-'+label+'.json');await save(dst,spec);
 const proof={source,oldManifestSha256:digest(await readFile(join(set,'freeze.json'))),copiedFileHashes:Object.fromEntries(Object.entries(files).filter(([k])=>k!=='oracle.json')),newUsualSeries:usual.seriesSha256,
  exactBuild:(await json(join(dir,'usual/protocol.json'))).build===(await json(join(sharedRoot,'protocol.json'))).build};
 return {path:dst,proof};
}
