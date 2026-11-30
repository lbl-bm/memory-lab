import {readFile,writeFile} from 'node:fs/promises';
import {comparePair,pairLimits,prioritizePair} from './paired-workflow.mjs';
const [usual,pair,base,dest,md]=process.argv.slice(2);
const report=JSON.parse(await readFile(base,'utf8')),old=report.retentionRanking;
const selected=new Set([...old.ranked,...old.unranked].map(x=>x.nodeId));
const comparison=await comparePair(usual,pair,selected);
report.singleArmOrder=old.ranked.map(r=>r.nodeId);
report.retentionRanking=prioritizePair(old,comparison);
report.pairedWorkflow=comparison;
report.pairedResources={elapsedMs:comparison.work.ms,maxRssKiB:process.resourceUsage().maxRSS};
if(report.pairedResources.maxRssKiB>pairLimits.maxRssKiB)throw Error('paired-worker-rss-limit');
const lines=['# Public lifecycle workflow comparison','',comparison.interpretation,'',
  'Paired evidence '+comparison.status+(comparison.reason?' ('+comparison.reason+')':'')+'. Single-arm and joint rankings use the same '+selected.size+' inspected objects.',
  '','Anomaly assessment '+report.retentionRanking.anomalyAssessment.status+'.','',
  '| Rank | Usual-arm object | Basis |','|---:|---:|---|',
  ...report.retentionRanking.ranked.map(x=>'| '+x.rank+' | '+x.nodeId+' | '+x.growthBasis+' |'),'',
  '| Owner | Event | Usual receiver | Reference receiver | Path comparison |','|---|---|---:|---:|---|',
  ...comparison.transitions.map(t=>'| '+[t.scope,t.event,t.usualReceiver,t.referenceReceiver??'unknown',t.status].join(' | ')+' |'),'',
  'The JSON contains all unranked candidates, evidence tiers, unknown reasons, both within-arm IDs and per-checkpoint observations.'];
await writeFile(dest,JSON.stringify(report,null,2)+'\n',{flag:'wx'});await writeFile(md,lines.join('\n')+'\n',{flag:'wx'});
