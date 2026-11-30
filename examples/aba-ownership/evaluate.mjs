import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {score as originalScore,hash} from '../paired-lifecycle/score.mjs';
const [rootArg,dest,rep,kind,inputMode='locked']=process.argv.slice(2),raw=resolve(rootArg),out=resolve(dest);
await mkdir(out,{recursive:true});assert.ok(['a','b'].includes(rep));
const json=async f=>JSON.parse(await readFile(f)),base=resolve('..'),home=resolve('examples/aba-ownership'),plan=await json(join(home,'plan.json'));
const r14=join(base,'memory-lab-action-attribution'),r15=join(base,'memory-lab-observation-capability');
const engines={r4:join(r14,'configs/r14-engines/r4'),r14:join(r14,'configs/r14-engines/r14'),r15,r16:resolve('.')};
assert.equal(execFileSync('git',['-C',r15,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),plan.base);
const runs=[];
async function addSeries(folder,kind,ids,flags,conditional=null){
  const frozen=await json(join(folder,'freeze.json'));
  for(const item of frozen.cases??frozen.rows??frozen.receipts){
    const id=item.id??item.name;if(ids&&!ids.includes(id))continue;
    const sub=join(folder,id),ordinary=item.arms?join(sub,'usual'):sub,files=item.arms?.usual?.files??item.files;
    const oracle=files?.['oracle.json']?await json(join(ordinary,'oracle.json')):null;
    runs.push({id,kind,sub,ordinary,files,frozen:item.status,positive:item.positive??flags?.find(x=>x.id===id)?.positive??[oracle?.positive],
      actual:item.pairSha256,conditional:conditional?.includes(id),oracle});
  }
}
if(kind==='fresh'){
  const f=await json(join(home,'frozen-'+rep+'.json')),manifestBytes=await readFile(join(raw,'freeze.json')),manifest=JSON.parse(manifestBytes);
  assert.ok(['locked','recapture'].includes(inputMode));assert.equal(manifest.rep,rep);
  assert.equal(manifest.planSha256,f.planSha256);assert.equal(manifest.planSha256,sha(await readFile(join(home,'plan.json'))));
  const project=r=>({name:r.name,positive:r.positive,build:r.build,status:r.status});
  assert.deepEqual(manifest.receipts.map(project),f.rows.map(project));
  if(inputMode==='locked')assert.equal(sha(manifestBytes),f.rawManifest);
  await addSeries(raw,'new',null);
}else if(kind==='ordinary-r3'){
  await addSeries(join(base,'memory-lab-retention-quality/runs',rep==='a'?'quality-v1':'quality-repeat'),'r3',null);
}else if(kind==='history'){
  await addSeries(join(base,'memory-lab-retention-quality/runs',rep==='a'?'quality-v1':'quality-repeat'),'r3',null);
  const chartPlan=await json(join(base,'memory-lab-paired-entry/examples/paired-entry/plan.json'));
  await addSeries(join(base,'memory-lab-paired-entry/runs/r12-'+rep),'development',['C1','C2','C3','C4','C5'],chartPlan.frozenNew);
  await addSeries(join(base,'memory-lab-local-release/runs/r13-local/r13-'+rep),'r13',['S3','C1','F3'],null,['S3','C1','F3']);
  await addSeries(join(r14,'runs/r14-'+rep),'r14',['N1','N3','N8'],null,['N1','N3','N8']);
  await addSeries(join(r15,'runs/bounded-'+rep),'r15',['S3','Q1','Q3'],null,['S3','Q1','Q3']);
}else throw Error('Unknown set');
function ranking(c,oracle,flags,additions=[]){
  const labels=oracle.labels??[oracle.labelId],presence=oracle.presence??[oracle.present],s=originalScore({report:c},labels,flags,presence);
  const added=new Map(additions.map(x=>[x.nodeId,x.tie])),targets=s.targets.map(t=>({...t,tie:t.tie??added.get(t.id)??null}));
  const positives=targets.filter(t=>t.positive),positiveIds=new Set(positives.map(t=>t.id)),order=[...s.order,...added.keys()];
  const metrics={positive:positives.length,selected:positives.filter(t=>t.selected).length,rr:positives.reduce((n,t)=>n+(t.tie?1/t.tie[1]:0),0)};
  for(const k of [1,3,10]){
    metrics['hit'+k]=positives.filter(t=>t.tie&&t.tie[1]<=k).length;
    // Worst-tie review for the added tier. Certified positive hits are subtracted
    // only when unavoidable within the budget. Original order is also preserved.
    const rest=Math.min(added.size,Math.max(0,k-s.order.length)),normalAdded=[...added.keys()].filter(id=>!positiveIds.has(id)).length;
    metrics['review'+k]=s.order.slice(0,k).filter(id=>!positiveIds.has(id)).length+Math.min(rest,normalAdded);
    metrics['rawOrderReview'+k]=order.slice(0,k).filter(id=>!positiveIds.has(id)).length;
  }
  return {order,targets,metrics,rankingHash:s.rankingHash,selectionHash:s.selectionHash,anomaly:s.anomaly,groups:s.counts.selectedGroups,objects:s.selected.length,
    literalCandidatePaths:c.groups.flatMap(g=>g.instances).filter(i=>i.path?.path||i.path?.witnessPath).length,
    allCandidateObjects:s.selected.length};
}
async function call(method,series,where,oracle,flags,{aba=false,pair=null,cold=false}={}){
  const argv=[join(engines[method],'src/cli.mjs'),'candidates','--rank-retention','--series',series,'--output',where];
  if(aba)argv.push('--aba-ownership');if(aba&&!cold)argv.push('--aba-traversal-diagnostic');if(pair)argv.push('--local-reference',pair);
  const start=performance.now(),p=spawnSync(process.execPath,argv,{encoding:'utf8',windowsHide:true,timeout:90000,maxBuffer:8*1024**2}),ms=Math.round(performance.now()-start);
  await save(where+'-invocation.json',{argv,ms,code:p.status,error:p.error?.message??null});
  if(![0,2].includes(p.status))return {status:'no-cli-result',exit:p.status,ms,error:p.stderr||p.stdout||p.error?.message};
  const m=JSON.parse(p.stdout),c=await json(m.resultPath);if(!c.retentionRanking?.ranked)return {status:'no-ranking',ms,error:c.error};
  const scored=ranking(c,oracle,flags),proof=c.abaOwnership??null,positiveIds=new Set(scored.targets.filter(t=>t.positive).map(t=>t.id));
  const pairRecord=c.pairedWorkflow??null;
  const result={status:'produced',exit:p.status,ms,workerKiB:c.resources.maxRssKiB,workerMs:c.resources.elapsedMs,...scored,literalWork:c.completeness?.examinedEdges??null,
    perGroup:Math.max(0,...c.groups.map(g=>g.instances.length)),pair:pairRecord?{status:pairRecord.status,reason:pairRecord.reason,
      paths:pairRecord.transitions.length,receivers:pairRecord.decisions.length,required:pairRecord.status==='compared'?[...pairRecord.transitions,...pairRecord.decisions].filter(v=>v.actionEvidence?.requiresReview!==false).length:1}:null};
  if(proof){
    const witnesses=proof.witnesses,steps=w=>2+2*w.releasedPeers.length;
    result.proof=proof;result.proposed=ranking(c,oracle,flags,proof.challenger.added);
    const pp=witnesses.filter(w=>positiveIds.has(w.target)),nn=witnesses.filter(w=>!positiveIds.has(w.target));
    result.expanded={witnesses:witnesses.length,requiredUnknown:proof.reason?1:0,positivePaths:pp.reduce((n,w)=>n+steps(w),0),nonTargetPaths:nn.reduce((n,w)=>n+steps(w),0),
      requiredAdditional:witnesses.reduce((n,w)=>n+steps(w),0)+(proof.reason?1:0),nonTargetWitnesses:nn.length,missedSelection:proof.challenger.outsideSelection.length};
  }
  return result;
}
const rows=[];
for(const item of runs){
  const {id,ordinary,sub,files,oracle,positive}=item,dir=join(out,item.kind+'-'+id);
  await mkdir(dir,{recursive:true});
  try{rows.push(await json(join(dir,'score.json')));continue;}catch(e){if(e.code!=='ENOENT')throw e;}
  const row={id,cohort:item.kind,rep,positive,methods:{}};rows.push(row);
  try{
    assert.ok(oracle,'No oracle');for(const [name,h] of Object.entries(files))assert.equal(sha(await readFile(join(ordinary,name))),h);
    const original=join(ordinary,'series.json'),s=await json(original);let series=original;
    if(item.kind!=='new'&&item.kind!=='r3'){
      const point=p=>({...p,path:resolve(ordinary,p.path),epochId:s.identity.epochId,sha256:files[p.path]});
      const clean={schemaVersion:s.schemaVersion,identity:s.identity,points:s.points.map(point),rootIds:s.rootIds,selection:s.selection};
      if(files['ready-0.heapsnapshot'])clean.abaActive={phase:'active',cycle:1,epochId:s.identity.epochId,path:resolve(ordinary,'ready-0.heapsnapshot'),sha256:files['ready-0.heapsnapshot']};
      series=join(dir,'ordinary-series.json');await save(series,clean);
    }
    row.input={seriesSha256:sha(await readFile(series)),originalSeriesSha256:files['series.json'],projected:series!==original,ordinaryFileDigests:files};
    row.oracle={ids:oracle.labels??[oracle.labelId],presence:oracle.presence??[oracle.present],audit:oracle.audit??null};
    if(kind==='ordinary-r3'){
      for(const m of (rep==='a'?['r14','r15']:['r15','r14']))row.methods[m]=await call(m,series,join(dir,m),oracle,positive);
      row.status=Object.values(row.methods).every(x=>x.status==='produced')?'produced':'cli-failure';
      await save(join(dir,'score.json'),row);continue;
    }
    const methods=item.kind==='r3'?['r4','r16']:['r4','r14','r15','r16'];if(rep==='b')methods.reverse();
    for(const m of methods)row.methods[m]=await call(m,series,join(dir,m),oracle,positive,{aba:m==='r16'});
    row.coldAudit=await call('r16',series,join(dir,'r16-cold'),oracle,positive,{aba:true,cold:true});
    if(item.conditional){
      row.conditional={};const pair=join(sub,'pair.json');assert.equal(sha(await readFile(pair)),item.actual);
      for(const m of ['r14','r15'])row.conditional[m]=await call(m,original,join(dir,m+'-paired'),oracle,positive,{pair});
    }
    const trial=row.methods.r16;
    if(item.kind==='new'&&id.endsWith('terminal-selective')){
      const normal=positive.map(()=>false),other=await call('r16',series,join(dir,'same-bytes-standby-contract'),oracle,normal,{aba:true});
      row.counterfactual={sameDigest:row.input.seriesSha256,sameAlgorithmOutput:hash(other.proof)===hash(trial.proof)&&other.rankingHash===trial.rankingHash,
        ordinary:other.metrics,proposed:other.proposed?.metrics,expanded:other.expanded,
        interpretation:'Counterfactual lifetime on these identical bytes. Actual subsequent reuse is measured on the separately captured parked twin.'};
    }
    row.status=[...Object.values(row.methods),row.coldAudit,...Object.values(row.conditional??{})].every(m=>m.status==='produced')?'produced':'cli-failure';
    row.sameConservative=trial.rankingHash===row.methods.r4.rankingHash;row.sameCandidates=trial.selectionHash===row.methods.r4.selectionHash;
  }catch(e){row.status='evaluation-failed';row.error=e.message;}
  await save(join(dir,'score.json'),row);console.log(rep,item.kind,id,row.status,row.methods.r16?.proof?.reason??'',row.methods.r16?.proof?.challenger?.added.length,row.error??'');
}
await save(join(out,'results.json'),{rep,kind,inputMode,rows});
if(rows.some(r=>r.status!=='produced'))process.exitCode=1;
