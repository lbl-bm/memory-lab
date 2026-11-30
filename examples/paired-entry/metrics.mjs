const add=(o,k,n=1)=>{o[k]=(o[k]??0)+n;};
export function distribution(values){
 const a=values.filter(x=>Number.isFinite(x)).sort((x,y)=>x-y),n=a.length;
 return n?{n,min:a[0],median:n%2?a[n>>1]:(a[n/2-1]+a[n/2])/2,p95:a[Math.ceil(.95*n)-1],max:a[n-1]}:{n:0};
}
export const successful=r=>r?.status==='produced';
export const value=(row,key)=>key==='shared'&&!row.pairSha256?row.cold:row[key];
export function targetStage(row,key,t){
 const m=value(row,key);if(!successful(m))return 'cli-or-capture-unavailable';
 if(!t)return 'target-not-assessed';
 const d=m.paired?.decisions?.find(v=>v.usualReceiver===t.id);
 if(t.rank)return 'ranked';
 if(!t.present)return 'absent-at-followup';
 if(m.paired?.reason==='cold-pair-index-budget')return t.selected?'selected-cold-index-unaffordable':'outside-selection-cold-index-unaffordable';
 if(d?.reason==='outside-r4-selection')return 'verified-contrast-outside-selection';
 if(d?.reason)return d.reason;
 if(m.paired?.reason)return m.paired.reason;
 if(m.paired?.status==='compared'&&!d)return 'no-validated-receiver-contrast';
 return t.selected?(t.reason??'selected-unranked'):'outside-selection';
}
export function summarize(rows,key){
 const m={windows:rows.length,planned:0,produced:0,normalWindows:0,mixedWindows:0,selectedPositive:0,hit3:0,hit10:0,conservative3:0,conservative10:0,
  reciprocal:0,normal3:0,normal10:0,mixed3:0,mixed10:0,allNonTarget3:0,allNonTarget10:0,visible:0,selectedObjects:0,statuses:{},targetStages:{},
  unknownAnomaly:0,expanded:{comparedWindows:0,withheldPairedWindows:0,paths:0,receivers:0,nonTargetPaths:0,nonTargetReceivers:0,nonTargetDistinctObjects:0,
   pureNormalPaths:0,pureNormalReceivers:0,mixedNonTargetPaths:0,mixedNonTargetReceivers:0},entryReasons:{},exchanges:0,displaced:0,added:0,
  missing:[],resources:{}};
 const samples={wallMs:[],workerPeakKiB:[],literalEdges:[],coldHeaderBytes:[],headerMinValidationRows:[],chargedPairWork:[],combinedGraphWork:[],verifiedHeaps:[],
  pairMs:[],pairBytes:[],descriptorBytes:[],ordinaryHeapBytes:[],ordinaryCensusNodes:[],ordinaryCensusEdges:[],selectedFamilies:[],selectedObjects:[]};
 for(const row of rows){
  const n=row.positive.filter(Boolean).length,pure=n===0,mixed=!!n&&row.positive.includes(false),x=value(row,key);
  m.planned+=n;m.normalWindows+=+pure;m.mixedWindows+=+mixed;
  if(!successful(x)){m.missing.push(row.key);add(m.statuses,x?.status??row.captureStatus??'missing');add(m.targetStages,'cli-or-capture-unavailable',n);continue;}
  m.produced++;add(m.statuses,x.reportStatus+'/exit '+x.exit);m.unknownAnomaly+=+(x.anomaly==='unknown');
  const a=x.metrics;m.selectedPositive+=a.selectedPositive;m.hit3+=a.hit3;m.hit10+=a.hit10;m.conservative3+=a.worstHit3;m.conservative10+=a.worstHit10;
  m.reciprocal+=a.worstReciprocal;m.normal3+=a.negative3;m.normal10+=a.negative10;m.mixed3+=a.mixed3;m.mixed10+=a.mixed10;
  m.allNonTarget3+=a.nonTarget3;m.allNonTarget10+=a.nonTarget10;m.visible+=a.visible;m.selectedObjects+=x.selected.length;
  x.targets.filter(t=>t.positive).forEach(t=>add(m.targetStages,targetStage(row,key,t)));
  const e=m.expanded,opt=x.optional;
  if(opt?.available)e.comparedWindows++;else if(row.pairSha256)e.withheldPairedWindows++;
  if(opt){
   for(const k of ['paths','receivers','nonTargetPaths','nonTargetReceivers'])e[k]+=opt[k];
   const pos=new Set(x.targets.filter(t=>t.positive).map(t=>t.id));
   const all=[...(x.paired?.transitions??[]),...(x.paired?.decisions??[])].map(d=>d.usualReceiver);
   e.nonTargetDistinctObjects+=new Set(all.filter(id=>!pos.has(id))).size;
   if(pure){e.pureNormalPaths+=opt.nonTargetPaths;e.pureNormalReceivers+=opt.nonTargetReceivers;}
   if(mixed){e.mixedNonTargetPaths+=opt.nonTargetPaths;e.mixedNonTargetReceivers+=opt.nonTargetReceivers;}
  }
  const entry=x.entry,w=entry?.work,ordinary=x.ordinaryPreprocessing;
  if(entry){add(m.entryReasons,x.paired?.reason??entry.reason??'none');m.exchanges+=+(entry.status==='exchanged');m.added+=entry.added.length;m.displaced+=entry.displaced.length;}
  const rss=[x.resources?.r4Worker?.maxRssKiB,x.resources?.pairedWorker?.maxRssKiB].filter(Number.isFinite);
  for(const [k,v] of Object.entries({wallMs:x.ms,workerPeakKiB:rss.length?Math.max(...rss):null,literalEdges:x.resources?.pathEdges,coldHeaderBytes:w?.headersReadBytes,
   headerMinValidationRows:w?.lastHeader?.minimumValidationRows,chargedPairWork:w?.charged,combinedGraphWork:w?.totalGraphWork,verifiedHeaps:w?.verifiedHeaps,
   pairMs:x.paired?.work?.ms,pairBytes:x.paired?.work?.bytes,descriptorBytes:w?.descriptorBytes,ordinaryHeapBytes:ordinary?.heapBytes,
   ordinaryCensusNodes:ordinary?.censusNodes,ordinaryCensusEdges:ordinary?.censusEdges,selectedFamilies:x.counts.selectedGroups,selectedObjects:x.selected.length}))
   if(Number.isFinite(v))samples[k].push(v);
 }
 m.conservativeMRR=m.planned?m.reciprocal/m.planned:null;m.resources=Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,distribution(v)]));return m;
}
export function comparison(rows,oldKey,newKey){
 const out={sameMembership:0,sameRanks:0,compared:0,firstTimeSelected:[],lostSelection:[],newTop3:[],lostTop3:[],newTop10:[],lostTop10:[],
  increasedReview:[],decreasedReview:[],optionalIncreases:[],withheldDiagnostics:[],displacedObjects:[],addedObjects:[],inconsistentBudgets:[],omitted:[]};
 for(const r of rows){
  const a=value(r,oldKey),b=value(r,newKey);
  if(!successful(a)||!successful(b)){out.omitted.push(r.key);continue;}out.compared++;out.sameMembership+=+(a.selectionHash===b.selectionHash);out.sameRanks+=+(a.rankingHash===b.rankingHash);
  if(a.selected.length!==b.selected.length||a.counts.selectedGroups!==b.counts.selectedGroups||b.counts.selectedGroups>16||b.selected.length>64||b.entry?.displaced?.length>2)out.inconsistentBudgets.push(r.key);
  const added=b.selected.filter(id=>!a.selected.includes(id)),displaced=a.selected.filter(id=>!b.selected.includes(id));
  const positive=new Set(a.targets.filter(t=>t.positive).map(t=>t.id));
  for(const id of displaced)out.displacedObjects.push({key:r.key,id,oldRank:a.order.indexOf(id)+1||null,positive:positive.has(id)});
  for(const id of added)out.addedObjects.push({key:r.key,id,newRank:b.order.indexOf(id)+1||null,positive:positive.has(id)});
  for(const target of a.targets.filter(t=>t.positive)){
   const t=b.targets.find(x=>x.id===target.id),mark={key:r.key,id:t.id,old:target.rank,new:t.rank,oldTie:target.tie,newTie:t.tie};
   if(!target.selected&&t.selected)out.firstTimeSelected.push(mark);if(target.selected&&!t.selected)out.lostSelection.push(mark);
   for(const k of [3,10]){const was=!!target.tie&&target.tie[1]<=k,now=!!t.tie&&t.tie[1]<=k;if(was&&!now)out['lostTop'+k].push(mark);if(now&&!was)out['newTop'+k].push(mark);}
  }
  for(const k of ['negative3','negative10','mixed3','mixed10','nonTarget3','nonTarget10']){
   if(b.metrics[k]===a.metrics[k])continue;
   const field=b.metrics[k]>a.metrics[k]?'increasedReview':'decreasedReview';
   out[field].push({key:r.key,metric:k,before:a.metrics[k],after:b.metrics[k]});
  }
  if(a.optional?.available&&!b.optional?.available)out.withheldDiagnostics.push(r.key);
  for(const k of ['nonTargetPaths','nonTargetReceivers']){
   if((b.optional?.[k]??0)>(a.optional?.[k]??0))out.optionalIncreases.push({key:r.key,metric:k,before:a.optional?.[k]??0,after:b.optional[k]});
  }
 }
 return out;
}
