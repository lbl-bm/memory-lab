import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {digest,hash,score} from '../paired-lifecycle/score.mjs';
import {expand} from '../action-attribution/expand.mjs';
import {save} from '../paired-lifecycle/collect.mjs';

const [rawArg,output,rep,set]=process.argv.slice(2),raw=resolve(rawArg),out=resolve(output);
const json=async f=>JSON.parse(await readFile(f));
const previous=resolve('../memory-lab-action-attribution'),oldEng=join(previous,'configs/r14-engines');
const archived=await json('examples/action-attribution/results.json'),plan=await json('examples/observation-capability/plan.json');
const fresh=set==='fresh',manifest=fresh?await json(join(raw,'freeze.json')):null;
const cases=fresh?manifest.rows:archived.rows.filter(r=>r.rep===rep);
assert.equal(cases.length,fresh?15:21);await mkdir(out,{recursive:true});
function review(p,positive){
  const raw=expand(p),required=raw.filter(x=>x.required);
  return {available:!!p,raw:raw.length,required:required.length,unknown:raw.filter(x=>x.status==='unknown').length,
    pairs:raw.filter(x=>x.kind==='pair').length,requiredNonTarget:required.filter(x=>x.kind!=='pair'&&(!x.ids.length||x.ids.some(v=>!positive.has(v)))).length,
    rawOther:raw.filter(x=>x.kind!=='pair'&&(!x.ids.length||x.ids.some(v=>!positive.has(v)))).length,
    checkpointRows:raw.flatMap(x=>x.phases.flatMap(y=>y.paths)).length,
    records:raw.map(v=>({key:v.key,kind:v.kind,required:v.required,ids:v.ids,status:v.status,reason:v.reason}))};
}
async function cli(method,series,pair,dir,oracle,flags){
  const file=method==='r15'?resolve('src/cli.mjs'):join(oldEng,method,'src/cli.mjs');
  const args=[file,'candidates','--rank-retention','--series',series,'--output',dir];
  if(method!=='r4')args.push('--local-reference',pair);
  const start=performance.now(),cmd=spawnSync(process.execPath,args,{windowsHide:true,encoding:'utf8',timeout:110000,maxBuffer:4*1024**2});
  const ms=Math.round(performance.now()-start);
  if(![0,2].includes(cmd.status))return {status:'not-produced',exit:cmd.status,error:cmd.error?.message??cmd.stderr,ms};
  const message=JSON.parse(cmd.stdout),report=await json(message.resultPath);
  const s=score({report,status:'produced'},oracle.labels,flags,oracle.presence),p=report.pairedWorkflow;
  const ranked=report.retentionRanking,ids=new Set(oracle.labels.filter((_,i)=>flags[i]));
  return {status:'produced',exit:cmd.status,ms,rssKiB:Math.max(report.resources?.maxRssKiB??0,report.pairedResources?.maxRssKiB??0),
    groups:s.counts.selectedGroups,objects:s.selected.length,perGroup:Math.max(0,...report.groups.map(g=>g.instances.length)),targets:s.targets,metrics:s.metrics,
    expanded:review(p,ids),pairStatus:p?.status??'unavailable',pairReason:p?.reason??null,rankingHash:hash(ranked),selectionHash:s.selectionHash,anomaly:s.anomaly,
    work:report.pairedEntry?.work??null};
}
const slimHistorical=m=>({status:m.status,targets:m.targets,metrics:m.metrics,rankingHash:m.rankingHash,pairStatus:m.pairStatus,pairReason:m.pairReason,
  groups:m.groups,objects:m.objects,perGroup:m.perGroup,ms:m.ms,rssKiB:m.rssKiB,work:m.work,expanded:m.expanded?{available:true,raw:m.expanded.rawUnits,required:m.expanded.requiredUnits,unknown:m.expanded.unknown,
    pairs:m.expanded.requiredPairs,requiredNonTarget:m.expanded.requiredOtherPaths+m.expanded.requiredOtherReceivers}:null});
const rows=[];
for(const c of cases){
  const dir=fresh?join(raw,c.id):c.set==='new'?join(previous,'runs/r14-'+rep,c.id):resolve('../memory-lab-local-release/runs/r13-local/r13-'+rep,c.id);
  const work=join(out,c.id);await mkdir(work,{recursive:true});
  try{const existing=await json(join(work,'score.json'));rows.push(existing);continue;}catch(e){if(e.code!=='ENOENT')throw e;}
  const row={id:c.id,positive:c.positive,rep,set,category:fresh?(plan.regression.includes(c.id)?'regression':'new'):c.set,methods:{}};
  rows.push(row);
  try{
    if(fresh)assert.equal(c.status,'frozen',c.error);
    const pair=join(dir,'pair.json'),series=join(dir,'usual/series.json');
    const pd=digest(await readFile(pair)),sd=digest(await readFile(series));assert.equal(pd,c.pairSha256);assert.equal(sd,fresh?c.arms.usual.files['series.json']:c.seriesSha256);
    row.input={pair:pd,series:sd};const oracle=await json(join(dir,'usual/oracle.json'));
    assert.equal(oracle.labels.length,c.positive.length);
    if(!fresh){row.methods.r4=slimHistorical(c.methods.r4);row.methods.r14=slimHistorical(c.methods.r14);}
    else {
      row.collection={};
      for(const [arm,a] of Object.entries(c.arms)){
        const path=join(dir,arm),bytes=await readFile(join(path,'capture.json'));assert.equal(digest(bytes),a.receiptSha256);
        for(const [file,h] of Object.entries(a.files))assert.equal(digest(await readFile(join(path,file))),h);
        const r=JSON.parse(bytes),p=await json(join(path,'protocol.json')),l=a.files['local.json']?await json(join(path,'local.json')):null;
        const pages=l?.stages.flatMap(s=>[...s.before,...s.after])??[],legacy=arm.startsWith('usual')?await json(join(path,'series.json')):null;
        const denied=Object.fromEntries([...new Set(pages.filter(o=>!o.complete).map(o=>o.reason))].map(why=>[why,pages.filter(o=>o.reason===why).length]));
        const calls=cost=>cost?.byMethod?.['DOMDebugger.getEventListeners']?.calls??0;
        const cost=x=>x?Object.fromEntries(['calls','responses','responseRows','requestBytes','responseBytes','listenerRows','enumerationRows','events','eventBytes','elapsedMs','nodePeakKiB','census','byMethod'].map(k=>[k,x[k]])):null;
        row.collection[arm]={profile:r.profile,ms:r.ms,nodePeakKiB:r.nodePeakKiB,browserProcessPeakKiB:r.browser.maxIndividualPeakKiB,
          sampledBrowserTreeKiB:r.browser.sampledTotalKiB,browserMeasurement:r.browser.monitoringCDP,
          heaps:r.heapCount,heapBytes:r.heapBytes,localNativeQueries:calls(r.localCost),legacyNativeQueries:calls(r.heapCost),
          localExpectedPages:pages.filter(o=>o.complete).length,writerWork:l?.observer?.writerWork??null,
          baselineOwners:legacy?.baselineOwners??null,scopeChecks:l?Object.fromEntries(l.scopeKeys.map(k=>[k,{certified:pages.filter(o=>o.scope===k&&o.complete).length,unavailable:pages.filter(o=>o.scope===k&&!o.complete).length}])):null,denied,pre:p.pre,action:p.action,post:p.post,business:r.public.behavior,
          ordinalHeapInventory:legacy?!!legacy.listenerInventory:null,local:cost(r.localCost),ordinaryHeap:cost(r.heapCost),observability:r.observability};
        assert.equal(calls(r.localCost),pages.filter(o=>o.complete).length);
        if(arm.endsWith('-off'))assert.equal(calls(r.localCost)+calls(r.heapCost),0);
        if(arm.startsWith('reference'))assert.ok(!r.heapCost&&!r.heapCount);
      }
    }
    for(const m of fresh?(rep==='a'?['r4','r14','r15']:['r15','r14','r4']):['r15'])row.methods[m]=await cli(m,series,pair,join(work,m),oracle,c.positive);
    row.sameAsR4=row.methods.r15.rankingHash===row.methods.r4.rankingHash;
    row.sameAsR14=row.methods.r15.rankingHash===row.methods.r14.rankingHash;
    row.status=Object.values(row.methods).every(m=>m.status==='produced')?'produced':'cli-failure';
  }catch(e){row.status='evaluation-failed';row.error=e.stack;}
  await save(join(work,'score.json'),row);console.log(rep,set,c.id,row.status,row.methods.r15?.pairReason??row.methods.r15?.targets.map(t=>t.rank),row.error?.split('\n')[0]??'');
}
await save(join(out,'results.json'),{set,rep,rows});
if(rows.some(x=>x.status!=='produced'))process.exitCode=1;
