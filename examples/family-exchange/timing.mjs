import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {save} from '../paired-lifecycle/collect.mjs';
import {json,hash,invoke,legacy} from './grade.mjs';
const out=resolve(process.argv[2]??'runs/serial'),scores=resolve(process.argv[3]??'runs/scored');await mkdir(out,{recursive:true});
const rows=[];
for(const rep of ['a','b'])for(const [set,id,dir] of [['r19','download-normal',join(legacy,'runs')],['new','omission','runs'],['new','pressure','runs']]){
 const data=join(dir,rep,id),frozen=await json(join(scores,set,rep,id,'score.json'));
 for(const order of [['fixed','exchange'],['exchange','fixed']])for(const method of order){
   const call=await invoke(method,join(data,'usual/series.json'),join(data,'pair.json'),join(out,String(rows.length))),m=frozen.methods[method];
   assert.equal(hash(call.raw.retentionRanking),m.rankHash);assert.deepEqual(call.raw.activeRelease.leads.map(x=>x.usualReceiver),m.actionIds);
   assert.deepEqual(call.raw.pairedEntry.added,m.exchange.added);assert.deepEqual(call.raw.pairedEntry.displaced,m.exchange.displaced);
   rows.push({set,rep,id,method,ms:call.ms,workerMs:call.raw.resources.elapsedMs,peakKiB:call.raw.resources.maxRssKiB,work:call.raw.pairedEntry.work.totalGraphWork,heapReads:call.raw.pairedEntry.ordinaryPreprocessing.heapReads,file:call.file});
 }
}
await save(join(out,'timings.json'),rows);console.log(rows.length,'serial cold workers');
