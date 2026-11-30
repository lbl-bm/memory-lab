import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,hash,invoke} from './cli-score.mjs';

const out=resolve(process.argv[2]??'runs/history');await mkdir(out,{recursive:true});
const batch=resolve('../memory-lab-batch-retention'),action=resolve('../memory-lab-action-attribution'),local=resolve('../memory-lab-local-release');
const prev=await json(join(batch,'runs/scored/scores.json')),lock=await json(join(batch,'examples/batch-retention/inputs.json')),old=await json(join(action,'examples/action-attribution/results.json'));
const windows=[],pairs=[],defaults=[];
async function brief(name,series,pair,folder){
 const result=await invoke(name,series,pair,folder),raw=result.raw;if(!raw)return result;
 return {status:result.status,file:result.file,ms:result.ms,ranking:raw.retentionRanking?hash(raw.retentionRanking):null,
  selected:hash(raw.groups.flatMap(g=>g.instances.map(i=>i.nodeId)).sort((a,b)=>a-b)),order:raw.retentionRanking?.ranked.map(r=>r.nodeId)??null,
  markdown:result.markdown,active:raw.activeRelease?.status??null,activeReason:raw.activeRelease?.reason??null,pair:raw.pairedWorkflow?.status??null,
  action:raw.pairedWorkflow?.decisions.filter(d=>d.status==='scoped-path-contrast').map(d=>d.usualReceiver)??null,
  addedFlag:Object.hasOwn(raw,'activeRelease')};
}
for(const row of prev){
 const dir=join(batch,'runs',row.rep,row.id),series=join(dir,'series.json'),win=lock.rows.find(x=>x.rep===row.rep&&x.id===row.id),s=await json(series);
 assert.equal(sha(await readFile(series)),win.files['series.json']);for(const p of s.points)assert.equal(sha(await readFile(join(dir,p.path))),win.files[p.path]);
 const now=await brief('ordinary',series,null,join(out,'r18',row.rep,row.id)),was=row.outputs.series.r4;
 windows.push({rep:row.rep,id:row.id,input:row.input,oldRanking:was.rankingHash,oldSelection:was.selectionHash,now,
  sameRanking:now.ranking===was.rankingHash,sameSelection:now.selected===was.selectionHash,targets:was.targets,hits:was.metrics.hits,count:was.metrics.denom});
}
for(const rep of ['a','b'])for(const id of ['S3','T1','F1','M1','N1','N3','N7']){
 const dir=id[0]==='N'?join(action,'runs','r14-'+rep,id):join(local,'runs/r13-local','r13-'+rep,id);const series=join(dir,'usual/series.json'),pair=join(dir,'pair.json');
 const expected=old.rows.find(x=>x.rep===rep&&x.id===id);assert.equal(sha(await readFile(series)),expected.seriesSha256);assert.equal(sha(await readFile(pair)),expected.pairSha256);
 const run={};for(const name of ['ordinary','r14','active'])run[name]=await brief(name,series,pair,join(out,'r14',rep,id,name));
 const ids=expected.oracle.ids,positive=expected.positive,was=expected.methods;
 pairs.push({rep,id,ids,positive,run,archived:was.r14.targets,unchangedR4:run.ordinary.ranking===was.r4.rankingHash,exactR14:run.r14.ranking===was.r14.rankingHash,
   activeFallsBack:run.active.ranking===run.ordinary.ranking&&run.active.selected===run.ordinary.selected&&run.active.active==='unknown'});
}
for(const [i,series] of [join(batch,'runs/a/channel-accumulate/series.json'),resolve('runs/a/download-normal/usual/series.json')].entries()){
 const a=await brief('r4plain',series,null,join(out,'plain'+i,'r4')),b=await brief('plain',series,null,join(out,'plain'+i,'new'));
 defaults.push({input:sha(await readFile(series)),a,b,sameMarkdown:a.markdown===b.markdown,sameSelection:a.selected===b.selected,ordinaryKeys:!a.addedFlag&&!b.addedFlag});
}
await save(join(out,'history.json'),{windows,pairs,defaults});console.log('R18',windows.filter(x=>x.sameRanking&&x.sameSelection).length,'/',windows.length,
 'R14',pairs.filter(x=>x.exactR14).length,'/',pairs.length,'fallback',pairs.filter(x=>x.activeFallsBack).length,'plain',defaults.filter(x=>x.sameMarkdown).length);
