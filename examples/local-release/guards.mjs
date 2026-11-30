import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {json,save,invoke,measured,digest,verifyFiles,plan,refs} from './eval-tools.mjs';
const [dest,rawArg='runs/r13-local',engArg='runs/r13-local/engines']=process.argv.slice(2),out=resolve(dest),raw=resolve(rawArg),eng=resolve(engArg);
await mkdir(out);const rows=[],label=digest(out).slice(0,12);
function reseal(l){let prior=null;for(const s of l.stages){s.prior=prior;const {digest:old,...fields}=s;prior=digest(JSON.stringify(fields));s.digest=prior;}l.finalDigest=prior;}
for(const rep of ['a','b'])for(const id of ['S3','F1']){
 const dir=join(raw,'r13-'+rep,id),series=join(dir,'usual','series.json'),original=await json(join(dir,'pair.json')),spec=plan.cases.find(c=>c.id===id);
 const rec=await json(join(dir,'receipt.json'));await verifyFiles(join(dir,'reference'),rec.arms.reference.files);
 const oracle=await json(join(dir,'usual/oracle.json')),work=join(out,rep+id);await mkdir(work);
 const baseline=measured(await invoke(eng,'r4',series,null,join(work,'single')),oracle.labels,spec.positive,oracle.presence);
 for(const which of ['missing-phase','partial-page','stale-session','bad-digest']){
  const pair=structuredClone(original),local=await json(join(dir,'reference/local.json'));
  let body=local;if(which==='missing-phase')local.stages.splice(3,1);
  if(which==='partial-page'){for(const side of ['before','after']){const o=local.stages[2][side][0];o.complete=false;o.reason='truncated-local-page';}reseal(local);}
  if(which==='stale-session')body=await json(join(raw,'r13-'+(rep==='a'?'b':'a'),id,'reference','local.json'));
  if(which==='bad-digest')local.stages[2].cycle=812;
  const file='guard-'+label+'-'+which+'.json',descriptor='pair-'+label+'-'+which+'.json';
  await save(join(dir,file),body);pair.arms.reference.local=file;
  if(which!=='bad-digest')pair.arms.reference.localSha256=digest(await readFile(join(dir,file)));
  await save(join(dir,descriptor),pair);
  const m=measured(await invoke(eng,'local13',series,join(dir,descriptor),join(work,which)),oracle.labels,spec.positive,oracle.presence);
  const item={id,rep,which,positive:spec.positive,status:m.status,expected:{'missing-phase':'missing-checkpoint','stale-session':'unbound-session','bad-digest':'artifact-digest-mismatch','partial-page':'truncated-local-page'}[which],
   reason:m.paired?.reason,rank:m.targets?.map(t=>t.rank)??null,targets:m.targets,metrics:m.metrics,optional:m.optional,sameRanking:m.rankingHash===baseline.rankingHash,
   inputDigest:digest(await readFile(join(dir,descriptor))),receiptSha256:digest(await readFile(join(dir,file))),graphWork:m.entry?.work.totalGraphWork,within:m.entry?.work.withinColdLimit};
  rows.push(item);await save(join(work,which+'-score.json'),item);
 }await verifyFiles(join(dir,'reference'),rec.arms.reference.files);
}await save(join(out,'results.json'),{refs,rows});console.log(rows.map(r=>[r.id,r.which,r.reason,r.sameRanking]));
