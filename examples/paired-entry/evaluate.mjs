import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve,relative,dirname,isAbsolute} from 'node:path';
import {gzipSync} from 'node:zlib';
import {json,save,root,plan,histories} from './common.mjs';
import {score,hash,digest} from '../paired-lifecycle/score.mjs';

const [output,shard,rawArg='runs',engArg='runs/engines',lockMode='locked']=process.argv.slice(2);
const batches={h1:['quality','browser','review'],h2:['dispatch','r7','r8'],h3:['r9','r10']};
if(!output||(!batches[shard]&&!/^(r11|new|timing)-[ab]$/.test(shard))||!['locked','recapture'].includes(lockMode))
  throw Error('Usage: evaluate.mjs NEW_SHARD h1|h2|h3|r11-a|r11-b|new-a|new-b|timing-a|timing-b [RAW_PARENT] [ENGINES] [locked|recapture]');
const out=resolve(output),raw=resolve(rawArg),eng=resolve(engArg),refs=await json(join(eng,'refs.json'));
assert.equal(refs.r4,plan.default);assert.equal(refs.r11,plan.base);assert.equal(refs.r12,'6e094849fc1af69655e4df8c77336a7d703a0c4f');
await mkdir(out);
const previous=await json(new URL('../paired-lifecycle/results.json',import.meta.url));
const oldSets=[...previous.sets,...previous.confirmation.sets];
const suffix=shard.slice(-1),timing=shard.startsWith('timing-'),fresh=shard.startsWith('new-');
const selected=oldSets.filter(s=>{
  const prefix=s.name.split('-')[0];
  if(batches[shard])return batches[shard].includes(prefix);
  return !fresh&&prefix==='r11'&&s.name.endsWith('-'+suffix)&&(!timing||/-(dev|held)-/.test(s.name));
});
if(fresh||timing)selected.push({name:'r12-'+suffix,horizon:'original',rows:plan.frozenNew});
const sets=[],methods={r4:['r4'],r11:['r11','--paired-workflow'],cold:['r12','--paired-entry'],shared:['r12','--entry-ablation']};
async function verify(folder,files){
  for(const [file,expected] of Object.entries(files))assert.equal(digest(await readFile(join(folder,file))),expected,file);
}
const safeOutput=(parent,file)=>{const r=relative(parent,file);assert.ok(r&&!r.startsWith('..')&&!isAbsolute(r),'Generated output path');};
async function run(engine,flag,series,pair,dest){
  const args=[join(eng,engine,'src/cli.mjs'),'candidates','--rank-retention','--series',series,'--output',dest];
  if(flag&&pair)args.push(flag,pair);
  const begin=performance.now(),p=spawnSync(process.execPath,args,{windowsHide:true,encoding:'utf8',timeout:175000,maxBuffer:8*1024**2});
  const duration=Math.round(performance.now()-begin);
  const info={ms:duration,exit:p.status,processSignal:p.signal,status:'produced'};await save(dest+'-invocation.json',{args,node:process.execPath,...info});
  if(![0,2].includes(p.status))return {...info,status:'process-failed',error:p.error?.message??p.stderr??''};
  try{
    const answer=JSON.parse(p.stdout),file=resolve(answer.resultPath),md=resolve(answer.markdownPath);
    safeOutput(dest,file);safeOutput(dest,md);const report=await json(file),markdownHash=digest(await readFile(md));
    const control=answer.referenceResultPath?await json(answer.referenceResultPath):null;
    // Only compress the CLI products just generated below this invocation. Frozen inputs are elsewhere.
    for(const name of ['candidates.json','candidates.md','r11-control.json']){
      const folder=dirname(file);if(!(await readdir(folder)).includes(name))continue;
      const p=join(folder,name);safeOutput(dest,p);const data=await readFile(p);
      await writeFile(p+'.gz',gzipSync(data,{level:1}),{flag:'wx'});await unlink(p);
    }
    return {...info,report,markdownHash,control};
  }catch(error){return {...info,status:'no-usable-output',error:error.message};}
}
function measured(inv,labels,positive,presence){
  const {control,...plain}=inv;
  const scored=score(plain,labels,positive,presence);if(!inv.report)return scored;
  const p=inv.report.pairedWorkflow,entry=inv.report.pairedEntry,targets=new Set(labels.filter((_,i)=>positive[i]));
  const optional={available:p?.status==='compared',reason:p?.reason??null,paths:p?.transitions?.length??0,receivers:p?.decisions?.length??0,
    nonTargetPaths:p?.transitions?.filter(x=>!targets.has(x.usualReceiver)).length??0,nonTargetReceivers:p?.decisions?.filter(x=>!targets.has(x.usualReceiver)).length??0};
  const summary={...scored,paired:p?{status:p.status,reason:p.reason,decisions:p.decisions,transitions:p.transitions,work:p.work}:null,
    optional,entry:entry??null,ordinaryPreprocessing:inv.report.ordinaryPreprocessing??inv.report.pairedEntry?.ordinaryPreprocessing??null,
    examinedEdges:inv.report.completeness?.examinedEdges??null};
  if(control){const x=score({report:control},labels,positive,presence);
    summary.control={selection:x.selectionHash,ranking:x.rankingHash,transitions:hash(x.paired?.transitions),decisions:hash(x.paired?.decisions)};}
  return summary;
}
function comparable(a,b){return a&&b&&a.status==='produced'&&b.status==='produced';}
for(const specSet of selected){
  const name=specSet.name,prefix=name.split('-')[0],isNew=prefix==='r12',paired=isNew||prefix==='r11',horizon=specSet.horizon;
  const base=isNew?join(raw,name):resolve(root,histories[prefix],name),bytes=await readFile(join(base,'freeze.json')),manifest=JSON.parse(bytes);
  const sha=digest(bytes);if(!isNew)assert.equal(sha,specSet.manifestSha256);
  else if(lockMode==='locked'){const frozen=await readFile(new URL('frozen-'+suffix+'.json',import.meta.url),'utf8');assert.equal(frozen.replaceAll('\r\n','\n'),bytes.toString().replaceAll('\r\n','\n'));}
  assert.deepEqual(manifest.cases.map(c=>c.id).sort(),specSet.rows.map(c=>c.id).sort());
  const outputDir=join(out,name+'-'+horizon);await mkdir(outputDir);
  const set={name,horizon,manifestSha256:sha,rows:[]};sets.push(set);
  for(const [i,spec] of specSet.rows.entries()){
    if(timing&&!['D1','H1','C1','T1'].includes(spec.id))continue;
    const rec=manifest.cases.find(c=>c.id===spec.id),dir=join(base,rec.id),dest=join(outputDir,rec.id);await mkdir(dest);
    const row={id:spec.id,positive:spec.positive,mode:spec.mode??null,form:spec.form??(isNew?(spec.id[0]==='C'?'Chart.js public canvas lifecycle':'native keyboard toolbar'):null),captureStatus:rec.status};
    set.rows.push(row);
    if(!['frozen','oracle-disagreement'].includes(rec.status)){row.failure=rec.error??rec.status;continue;}
    const check=async()=>{
      if(!paired)return verify(dir,rec.files);
      assert.equal(digest(await readFile(join(dir,'pair.json'))),rec.pairSha256);
      for(const a of ['usual','reference'])await verify(join(dir,a),rec.arms[a].files);
    };await check();
    const series=paired?join(dir,'usual','series.json'):join(dir,horizon==='original'?'series.json':horizon+'.json'),pair=paired?join(dir,'pair.json'):null;
    row.seriesSha256=digest(await readFile(series));if(!isNew)assert.equal(row.seriesSha256,spec.seriesSha256);row.pairSha256=rec.pairSha256??null;
    const ms=paired?Object.keys(methods):['r4','r11','cold'];
    if(timing&&(suffix==='b'||spec.id==='H1'))ms.reverse();
    const rawResults={};for(const k of ms){const [engine,flag]=methods[k];rawResults[k]=await run(engine,flag,series,pair,join(dest,k));}
    await check();
    // Oracle files and old scored targets are read only after all real engine processes have exited.
    const oracle=await json(join(dir,paired?'usual/oracle.json':'oracle.json')),labels=oracle.labels??[oracle.labelId];
    const presence=horizon==='original'?(oracle.presence??[oracle.present]):oracle.presence[horizon];
    assert.equal(labels.length,row.positive.length);
    for(const [k,v] of Object.entries(rawResults))row[k]=measured(v,labels,row.positive,presence);
    row.status=ms.every(k=>row[k].status==='produced')?'produced':'cli-failure';
    if(!isNew&&comparable(row.r4,spec.r4))row.oldR4OrderAndSelection=row.r4.selectionHash===spec.r4.selectionHash&&row.r4.rankingHash===spec.r4.rankingHash;
    if(paired){
      const ref=await json(join(dir,'reference/oracle.json')),a=await json(join(dir,'usual/protocol.json')),b=await json(join(dir,'reference/protocol.json'));
      row.capture={usualBytes:rec.arms.usual.bytes,referenceBytes:rec.arms.reference.bytes,usualMs:rec.arms.usual.ms,referenceMs:rec.arms.reference.ms,
        profile:rec.arms.usual.profile,usualPresence:presence,referencePresence:ref.presence,usualRegistry:oracle.registry,referenceRegistry:ref.registry,
        usualBehavior:oracle.behavior,referenceBehavior:ref.behavior,sameBuild:a.build===b.build,sameRoute:a.route===b.route,sameCommon:hash(a.common)===hash(b.common),
        sameReady:hash(a.pre)===hash(b.pre),beforeClose:[a.beforeClose,b.beforeClose],post:[a.post,b.post],action:b.action};
      if(comparable(row.r4,row.cold))row.coldMatchesR4=row.r4.rankingHash===row.cold.rankingHash&&row.r4.selectionHash===row.cold.selectionHash;
      if(comparable(row.r11,row.shared)){
        const c=row.shared.control,standard=row.r11;
        row.ablationVerified=c&&c.selection===standard.selectionHash&&c.ranking===standard.rankingHash&&c.decisions===hash(standard.paired?.decisions)&&c.transitions===hash(standard.paired?.transitions);
        const before=new Set(standard.selected),after=new Set(row.shared.selected);
        row.displaced=standard.selected.filter(id=>!after.has(id)).map(id=>({id,oldRank:standard.order.indexOf(id)+1||null,positive:labels.some((x,j)=>x===id&&row.positive[j])}));
        row.added=row.shared.selected.filter(id=>!before.has(id));
      }
    }else if(comparable(row.r4,row.cold)&&comparable(row.r4,row.r11)){
      row.exactSingle=[row.r11,row.cold].every(v=>v.evidenceHash===row.r4.evidenceHash&&v.markdownHash===row.r4.markdownHash);
    }
    await save(join(dest,'scores.json'),row);console.log(name,horizon,row.id,row.status);
  }
  await save(join(outputDir,'scores.json'),set);
}
await save(join(out,'results.json'),{refs,shard,timing,sets});
