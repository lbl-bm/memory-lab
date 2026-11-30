import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg,split,parent='runs',mode='locked']=process.argv.slice(2);
if(!outArg||!['history34','history56','fresh'].includes(split)||!['locked','recapture'].includes(mode))throw Error('Usage: evaluate.mjs NEW_OUTPUT history34|history56|fresh [FRESH_PARENT] [locked|recapture]');
const root=fileURLToPath(new URL('../../',import.meta.url)),out=resolve(outArg);
const json=async f=>JSON.parse(await readFile(f,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const planFile=new URL('plan.json',import.meta.url),plan=await json(planFile);
const refs={r4:plan.r4,r6:plan.r6,r7:'df268ed15570e48169d6bb2cefa423891319e1e4'};
const previous=await json(new URL('../dispatch-witness/results.json',import.meta.url));
const paths={
 'history34':[['quality-v1','quality-repeat','../memory-lab-retention-quality/runs'],['browser-witness','browser-repeat','../memory-lab-browser-retention-witness/runs']],
 'history56':[['review-primary','review-repeat','../memory-lab-registration-review/runs/isolated-action'],['dispatch-primary','dispatch-repeat','../memory-lab-dispatch-witness/runs']],
 'fresh':[['r7-primary','r7-repeat',parent]]};
await mkdir(out);
const engines={};
for(const [method,commit] of Object.entries(refs)){
  const dir=join(out,method);await mkdir(dir);
  const pack=spawnSync('git',['archive','--format=tar',commit,'--','src','package.json'],{cwd:root,maxBuffer:8*1024**2,windowsHide:true});
  assert.equal(pack.status,0,String(pack.stderr));
  const unpack=spawnSync('tar',['-xf','-','-C',dir],{input:pack.stdout,windowsHide:true});
  assert.equal(unpack.status,0,String(unpack.stderr));engines[method]=join(dir,'src/cli.mjs');
}
async function verify(folder,files){
  for(const [file,digest] of Object.entries(files))assert.equal(sha(await readFile(join(folder,file))),digest,file);
}
async function run(w,series,directory){
  const args=[engines[w],'candidates','--rank-retention','--series',series,'--output',join(directory,w)];
  if(w==='r6')args.push('--dispatch-witness');
  if(w==='r7')args.push('--cleanup-opportunity');
  const start=performance.now();
  const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:8*1024**2});
  const info={exit:p.status,ms:Math.round(performance.now()-start)};
  await save(join(directory,w+'-invocation.json'),{...info,args,executable:process.execPath});
  if(![0,2].includes(p.status))return {...info,status:'process-failed',error:p.error?.message??p.stderr};
  try{const env=JSON.parse(p.stdout),report=await json(env.resultPath);assert.ok(report.retentionRanking);return {...info,status:'produced',report};}
  catch(e){return {...info,status:'no-usable-output',error:e.message};}
}
function tie(row){
  const b=row.growthBasis;
  if(b==='completed-cleanup-opportunity')return 'completed';
  const tier=b==='verified-dispatch-cohort'?2:b==='registered-listener-cohort'?1:0;
  return [tier,row.consecutiveCloses,row.recentGrowth,b==='direct-holder'].join('/');
}
function score(output,labels,presence,positive){
  if(output.status!=='produced')return output;
  const {report,...info}=output,r=report.retentionRanking;
  const all=[...r.ranked,...r.unranked],order=r.ranked.map(v=>v.nodeId),end=r.checkpoints.length-1;
  const last=r.checkpoints.findLastIndex(v=>v.phase==='back'),dc=r.listenerWitness?.dispatchCoverage;
  const targets=labels.map((id,i)=>{
    const a=all.find(x=>x.nodeId===id),peers=a?.rank?r.ranked.filter(x=>tie(x)===tie(a)):[];
    const app=dc?.rows.find(x=>x.nodeId===id)?.observations??[];
    return {id,positive:positive[i],present:presence[i],selected:!!a,rank:a?.rank??null,tie:peers.length?[peers[0].rank,peers.at(-1).rank]:null,
      status:a?.rank?'ranked':!presence[i]?'absent-at-followup':a?'selected-unranked':'not-selected',reason:a?.reason??null,
      observedBack:!!(a?.observations?.[last]||app[last]),observedFollow:!!(a?.observations?.[end]||app[end]),
      matchedRegistrations:a?.cleanup?.map(w=>({scopeId:w.scopeId,recordId:w.recordId,handlerId:w.handlerId,promiseId:w.promiseId,
        releasedRecordIds:w.releasedRecordIds,checkpoints:w.checkpoints.map(p=>[p.phase,p.cycle,p.recordIndex])}))??[]};
  });
  const pos=targets.filter(t=>t.positive),neg=targets.filter(t=>!t.positive);
  const at=(ts,k)=>ts.filter(t=>t.rank && t.rank<=k).length;
  const ranks=pos.filter(t=>t.rank).map(t=>t.rank);
  return {...info,reportStatus:report.status,anomaly:r.anomalyAssessment.status,rankStatus:r.status,ranked:order.length,
    orderedHash:sha(JSON.stringify(order)),selectionHash:sha(JSON.stringify(all.map(v=>v.nodeId).sort((a,b)=>a-b))),
    sampled:r.scope.inspectedInstanceCount,groups:r.scope.selectedGroupCount,omittedGroups:r.scope.omittedGroupCount,omittedInGroups:r.scope.omittedInstanceCountInSelectedGroups,
    unknownRows:r.unranked.filter(a=>a.status==='unknown').length,targets,cleanup:r.cleanupWitness??null,
    scores:{positive:pos.length,hit3:at(pos,3),hit10:at(pos,10),first:ranks.length?Math.min(...ranks):null,
      rr:pos.reduce((n,t)=>n+(t.rank?1/t.rank:0),0),worstRR:pos.reduce((n,t)=>n+(t.tie?1/t.tie[1]:0),0),
      worstHit3:pos.filter(t=>t.tie && t.tie[1]<=3).length,worstHit10:pos.filter(t=>t.tie && t.tie[1]<=10).length,
      visible3:Math.min(3,order.length),visible10:Math.min(10,order.length),nonTarget3:Math.min(3,order.length)-at(pos,3),
      nonTarget10:Math.min(10,order.length)-at(pos,10),negativeTargets3:at(neg,3),negativeTargets10:at(neg,10)}};
}
const sets=[];
for(const [one,two,base] of paths[split])for(const name of [one,two]){
  const folder=resolve(root,base,name),bytes=await readFile(join(folder,'freeze.json')),manifest=JSON.parse(bytes),digest=sha(bytes);
  const history=previous.sets.find(s=>s.name===name);
  if(split==='fresh'){
    const planBytes=await readFile(planFile);
    assert.ok([sha(planBytes),sha(planBytes.toString('utf8').replaceAll('\r\n','\n'))].includes(manifest.planSha256));
    if(mode==='locked'){const locked=await readFile(new URL('frozen-'+name.slice(3)+'.json',import.meta.url));
      assert.ok([sha(locked),sha(locked.toString('utf8').replaceAll('\r\n','\n'))].includes(digest));}
  }else{assert.equal(digest,plan.history[name]);assert.equal(digest,history.manifestSha256);}
  const set={name,scope:split==='fresh'?'new capture':'unchanged historical bytes',manifestSha256:digest,browser:manifest.browser,node:process.version,rows:[]};
  sets.push(set);await mkdir(join(out,name));
  const specs=history?.rows??plan.cases;
  for(const spec of specs){
    const f=manifest.cases.find(v=>v.id===spec.id),dir=join(folder,spec.id),dst=join(out,name,spec.id);
    const row={id:spec.id,split:history?'historical':spec.split,positive:spec.positive,form:spec.form??spec.kind,
      heaps:Object.keys(f?.files??{}).filter(f=>f.endsWith('.heapsnapshot')).length,boundFiles:Object.keys(f?.files??{}).length};
    set.rows.push(row);
    if(f?.status!=='frozen'){row.status=f?.status??'missing-capture';continue;}
    await verify(dir,f.files);await mkdir(dst);
    const raw={};
    for(const w of Object.keys(refs))raw[w]=await run(w,join(dir,'series.json'),dst);
    await verify(dir,f.files);
    // Object labels, diagnostic registration identities and outcomes are scorer-only.
    const oracle=await json(join(dir,'oracle.json')),labels=oracle.labels??[oracle.labelId],presence=oracle.presence??[oracle.present];
    for(const w of Object.keys(refs))row[w]=score(raw[w],labels,presence,row.positive);
    row.status=Object.keys(refs).every(w=>row[w].status==='produced')?'paired':'unpaired';
    if(row.status==='paired'){
      row.sameSelection=new Set(Object.keys(refs).map(w=>row[w].selectionHash)).size===1;
      if(history){assert.equal(row.r4.orderedHash,spec.old.orderedHash);assert.equal(row.r6.orderedHash,spec.experiment.orderedHash);}
    }
    if(!history){
      row.response=oracle.response;row.afterDrain=oracle.afterDrain;row.registrationLedger=oracle.ledger;row.cost=await json(join(dir,'cost.json'));
    }
    console.log(name,spec.id,row.status,row.r7.targets?.map(t=>t.rank??'-').join(',')??'');
  }
  await save(join(out,name,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,sets});
