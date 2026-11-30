import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve,dirname,basename,relative} from 'node:path';
import {sha,save} from '../paired-lifecycle/collect.mjs';
import {histories} from '../paired-entry/common.mjs';
import {json,hash,invoke,metrics,sum} from './grade.mjs';
import {objectTier} from '../active-drain/cli-score.mjs';
const [outArg='runs/history',partArg='0',partsArg='1',previousOutput]=process.argv.slice(2),part=Number(partArg),parts=Number(partsArg),out=resolve(outArg);
const loc=name=>resolve('../memory-lab-'+name),list=[],r12=await json('examples/paired-entry/results.json'),r14=await json('examples/action-attribution/results.json');
const outRoot=join(out,'part-'+part);await mkdir(outRoot,{recursive:true});
const brief=m=>m?.targets?.filter(t=>t.positive).map(t=>({id:t.id,tie:t.tie??null}))??[];
for(const set of r12.sets){
 const name=set.name,category=name.split('-')[0],early=!['r11','r12'].includes(category),base=category==='r12'?join(loc('paired-entry'),'runs',name):resolve(histories[category],name);
 const bytes=await readFile(join(base,'freeze.json'));assert.equal(sha(bytes),set.sha256);const manifest=JSON.parse(bytes);
 for(const rec of manifest.cases){
  const key=name+'/'+set.horizon+'/'+rec.id,prev=r12.cases.find(x=>x.key===key),verified=r14.history.find(x=>x.key===key),dir=join(base,rec.id);
  const series=early?join(dir,set.horizon==='original'?'series.json':set.horizon+'.json'):join(dir,'usual/series.json');
  list.push({set:'R3-R12',key,rep:verified.rep,series,eligible:prev.methods.r4?.status==='produced',reason:rec.status,expected:prev.inputHashes?.series,
   heap:early?rec.files:rec.arms?.usual?.files,pair:null,rank:prev.methods.r4?.rankingHash,selected:prev.methods.r4?.selectionHash,targets:brief(prev.methods.r4),
   priorConditional:prev.methods.r11?brief(prev.methods.r11):null,denom:prev.positive.filter(Boolean).length});
 }
}
for(const row of r14.rows){
 const dir=row.set==='new'?join(loc('action-attribution'),'runs','r14-'+row.rep,row.id):join(loc('local-release'),'runs/r13-local','r13-'+row.rep,row.id);
 const s=join(dir,'usual/series.json'),p=join(dir,'pair.json'),cap=await json(join(dir,'usual/capture.json'));
 list.push({set:'R13-R14',key:row.set+'/'+row.id,rep:row.rep,series:s,pair:p,pairSha:row.pairSha256,eligible:true,expected:row.seriesSha256,
  heap:cap.files,rank:row.methods.r4.rankingHash,selected:row.methods.r4.selectionHash,targets:brief(row.methods.r4),priorConditional:brief(row.methods.r14),denom:row.positive.filter(Boolean).length});
}
const r15=await json('examples/observation-capability/results.json');
for(const row of r15.rows.filter(x=>x.set==='fresh')){
 const dir=join(loc('observation-capability'),'runs','bounded-'+row.rep,row.id),cap=await json(join(dir,'usual/capture.json'));
 list.push({set:'R15',key:row.id,rep:row.rep,series:join(dir,'usual/series.json'),pair:join(dir,'pair.json'),pairSha:row.input.pair,expected:row.input.series,eligible:true,heap:cap.files,
  rank:row.methods.r4.rankingHash,selected:row.methods.r4.selectionHash,targets:brief(row.methods.r4),priorConditional:brief(row.methods.r15),denom:row.positive.filter(Boolean).length});
}
const r16=await json('examples/aba-ownership/results.json'),r17=await json('examples/terminal-receipts/results.json'),r18=await json('examples/batch-retention/results.json');
const late=[...r17.history.map(x=>({rep:x.rep,id:x.cohort+'-'+x.id,ref:x.now})),...[...r17.rows,...r17.late].map(x=>({rep:x.rep,id:'r17-'+x.id,ref:x.methods.r4}))];
for(const row of r18.history){
 const ref=late.find(x=>x.rep===row.rep&&x.id===row.id),body=await json(join(loc('batch-retention'),row.result));
 list.push({set:'R16-R17',key:row.id,rep:row.rep,series:body.input.seriesPath,pair:null,expected:row.input,eligible:true,heap:r16.rows.find(v=>v.input.seriesSha256===row.input)?.input.ordinaryFileDigests,
  rank:row.oldRank,selected:row.oldSelection,targets:brief(ref.ref),denom:row.targets});
}
const r18scores=await json(join(loc('batch-retention'),'runs/scored/scores.json')),lock=await json('examples/batch-retention/inputs.json');
for(const row of r18scores)for(const horizon of ['series','extended']){
 const w=lock.rows.find(x=>x.rep===row.rep&&x.id===row.id),o=row.outputs[horizon].r4;
 list.push({set:'R18',key:row.id+'/'+horizon,rep:row.rep,series:join(loc('batch-retention'),'runs',row.rep,row.id,horizon+'.json'),pair:null,expected:w.files[horizon+'.json'],heap:w.files,
  eligible:true,rank:o.rankingHash,selected:o.selectionHash,targets:o.targets.map(x=>({id:x.id,tie:x.tie})),denom:o.metrics.denom});
}
const rows=[];
for(const [i,x] of list.entries()){
 if(i%parts!==part)continue;
 let recovery=null;
 if(previousOutput){const previous=await json(join(resolve(previousOutput),'part-'+part,'case-'+i,'row.json'));assert.equal(previous.input,x.expected);
  if(previous.status==='produced'){rows.push(previous);continue;}recovery=previous.reason;}
 const folder=join(outRoot,'case-'+i);await mkdir(folder,{recursive:true});
 try{const prior=await json(join(folder,'row.json'));assert.equal(prior.input,x.expected);rows.push(prior);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
 const row={...(recovery?{previousAttempt:recovery,digestSource:'Original R16 per-heap input manifest'}:{}),set:x.set,key:x.key,rep:x.rep,input:x.expected,n:x.denom,targets:x.targets,priorConditional:x.priorConditional??null,source:relative(resolve('.'),x.series).replaceAll('\\','/')};
 try{
   if(!x.eligible)throw Error('archived-'+x.reason);
   const bytes=await readFile(x.series);assert.equal(sha(bytes),x.expected);const s=JSON.parse(bytes),digests=[];
   for(const [j,p] of s.points.entries()){
    const exp=p.sha256??s.listenerInventory?.checkpoints?.[j]?.snapshotSha256??x.heap?.[p.path]??x.heap?.[basename(p.path)];
    if(!exp)throw Error('historical-heap-hash-unavailable: '+basename(p.path));
    const d=sha(await readFile(resolve(dirname(x.series),p.path)));assert.equal(d,exp);digests.push(d);
   }
   if(x.pair)assert.equal(sha(await readFile(x.pair)),x.pairSha);
   const m=await invoke(x.pair?'exchange':'ordinary',x.series,x.pair,folder);
   if(!m.raw)throw Error(m.error??m.status);
   const r=m.raw,ranking=hash(r.retentionRanking),selectionHash=hash(r.groups.flatMap(g=>g.instances.map(z=>z.nodeId)).sort((a,b)=>a-b));
   const order=r.retentionRanking.ranked.map(z=>({id:z.nodeId,tier:JSON.stringify(objectTier(z))}));
   row.status='produced';row.cli=m.file;row.ms=m.ms;row.heapDigests=digests;row.sameRank=ranking===x.rank;row.sameSelection=selectionHash===x.selected;
   row.current=metrics(order,x.targets.map(t=>t.id));row.active=r.activeRelease?.status??'no-paired-input';row.reason=r.activeRelease?.reason??null;row.added=r.pairedEntry?.added??[];
   row.displaced=r.pairedEntry?.displaced??[];row.work=r.pairedEntry?.work.totalGraphWork??r.completeness.examinedEdges;
 }catch(e){row.status='unproduced';row.reason=e.message;}
 await save(join(folder,'row.json'),row);rows.push(row);
 if(rows.length%30===0)console.log('history',part,rows.length,row.set,row.status);
}
await save(join(out,'history-'+part+'.json'),rows);console.log('history',part,rows.length,rows.filter(r=>r.sameRank&&r.sameSelection).length,rows.filter(r=>r.status==='unproduced').map(r=>[r.key,r.reason]).slice(0,5));
