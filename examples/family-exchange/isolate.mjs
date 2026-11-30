import assert from 'node:assert/strict';
import {mkdir,readFile,readdir,link} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save} from '../paired-lifecycle/collect.mjs';
import {json,hash,invoke,legacy} from './grade.mjs';
const root=resolve(process.argv[2]??'runs/no-oracle'),score=resolve(process.argv[3]??'runs/scored');await mkdir(root,{recursive:true});
const results=[];
for(const [i,[set,rep,id,base]] of [['r19','a','download-normal',join(legacy,'runs')],['new','b','pressure','runs']].entries()){
 const source=resolve(base,rep,id),sandbox=join(root,String(i)),locked=await json(join(score,set,rep,id,'score.json'));
 const pair=await json(join(source,'pair.json'));
 const allow=new Set(['pair.json',...Object.values(pair.arms).flatMap(arm=>[arm.series,arm.protocol,arm.local].filter(Boolean))]);
 const s=await json(join(source,'usual/series.json')),p=await json(join(source,'usual/protocol.json'));
 for(const item of [...s.points,p.ready])allow.add('usual/'+item.path);
 for(const arm of ['usual','reference'])await mkdir(join(sandbox,arm),{recursive:true});
 for(const file of allow)await link(join(source,file),join(sandbox,file));
 assert.ok([...allow].every(f=>!f.includes('oracle')&&!f.includes('evaluation')&&!f.includes('capture')));
 const call=await invoke('exchange',join(sandbox,'usual/series.json'),join(sandbox,'pair.json'),join(root,'out'+i)),r=call.raw,old=locked.methods.exchange;
 assert.equal(hash(r.retentionRanking),old.rankHash);assert.deepEqual(r.pairedEntry.added,old.exchange.added);assert.deepEqual(r.pairedEntry.displaced,old.exchange.displaced);
 assert.deepEqual(r.activeRelease.leads.map(x=>x.usualReceiver),old.actionIds);assert.equal(r.pairedEntry.work.totalGraphWork,old.work.totalGraphWork);
 results.push({set,rep,id,inputFiles:[...allow],sameRanking:true,sameChanges:true,sameGraphWork:true,selected:r.pairedEntry.preselection.scopeReceiver,priorIndexProbes:r.pairedEntry.preselection.existingIndexProbes,
  priorSlotEdges:r.pairedEntry.preselection.existingSuffixEdges,proofBeforeAdmission:true,output:call.file});
}
await save(join(root,'isolation.json'),results);console.log(results.map(x=>[x.id,x.inputFiles.length,x.sameChanges,x.sameGraphWork]));
