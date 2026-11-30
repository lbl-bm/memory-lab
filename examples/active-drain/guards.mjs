import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,link} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save,sha} from '../paired-lifecycle/collect.mjs';
import {json,invoke,hash} from './cli-score.mjs';
const source=resolve(process.argv[2]??'runs/a/download-omission'),base=resolve(process.argv[3]??'runs/guards'),rows=[];
await mkdir(base,{recursive:true});
const checks={
 remove:p=>{delete p.delivery19;},wrongEpoch:p=>{p.delivery19.epoch='stale-session';},wrongBuild:p=>{p.delivery19.build='stale-build';},
 wrongKey:p=>{p.delivery19.stages[3].primaryKey=p.delivery19.stages[3].peerKey;},duplicate:p=>{p.delivery19.stages[3]=p.delivery19.stages[2];},
 peerBytes:p=>{p.delivery19.stages[4].peer[0].body+='x';},badReadback:p=>{p.delivery19.reopened.rows[0]=[];},
 commandOrder:p=>{const q=p.delivery19.commands,i=q.findIndex(x=>x.startsWith('invoke '));q.splice(i+2,0,q.splice(i,1)[0]);},
 wrongInputs:p=>{p.delivery19.recipe.payloads.reverse();},wrongScope:p=>{p.delivery19.recipe.owner='#other';}};
for(const [name,change] of Object.entries(checks)){
 const dir=join(base,name),pair=await json(join(source,'pair.json'));
 for(const arm of ['usual','reference']){
  const sub=join(dir,arm);await mkdir(sub,{recursive:true});
  await link(join(source,arm,'local.json'),join(sub,'local.json'));const p=await json(join(source,arm,'protocol.json'));
  if(arm==='reference')change(p);
  await save(join(sub,'protocol.json'),p);pair.arms[arm].protocolSha256=sha(await readFile(join(sub,'protocol.json')));
  if(arm==='usual'){const s=await json(join(source,arm,'series.json'));for(const item of [...s.points,p.ready])await link(join(source,arm,item.path),join(sub,item.path));
   await link(join(source,arm,'series.json'),join(sub,'series.json'));}
 }
 await save(join(dir,'pair.json'),pair);
 const result=await invoke('active',join(dir,'usual/series.json'),join(dir,'pair.json'),join(dir,'out'));
 const a=result.raw?.activeRelease;assert.equal(a?.status,'unknown');assert.deepEqual(a.leads,[]);assert.notEqual(a.reason,'outside-r4-selection');
 rows.push({name,status:a.status,reason:a.reason,unhiddenRecords:a.review.length,anomaly:a.anomalyAssessment,file:result.file,work:result.raw.pairedEntry.work.totalGraphWork,order:hash(result.raw.retentionRanking)});
}
await save(join(base,'guards.json'),rows);console.log(rows.map(x=>x.name+'='+x.reason).join('\n'));
