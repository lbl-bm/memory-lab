export const count=(xs,f)=>xs.filter(f).length;
export function distribution(xs){
 const a=xs.filter(Number.isFinite).sort((a,b)=>a-b),n=a.length;if(!n)return {n};
 return {n,min:a[0],median:n%2?a[n>>1]:(a[n/2-1]+a[n/2])/2,p95:a[Math.ceil(.95*n)-1],max:a[n-1],sum:a.reduce((x,y)=>x+y,0)};
}
export function aggregate(rows,take){
 const out={windows:rows.length,positive:0,selected:0,hit3:0,hit10:0,worst3:0,worst10:0,rr:0,pureNormalWindows:0,mixedWindows:0,normal3:0,normal10:0,mixed3:0,mixed10:0,
  allNonTargets3:0,allNonTargets10:0,optional:{available:0,unavailable:0,nonTargetPaths:0,unassigned:0,nonTargetReceivers:0,pureNormalPaths:0,pureNormalReceivers:0,mixedPaths:0,mixedReceivers:0},
  produced:0,unavailable:[],incompatibleFullReference:0,ranked:[],states:{}};
 for(const row of rows){
  const p=row.positive.filter(Boolean).length,normal=!p,mixed=p>0&&row.positive.includes(false);out.positive+=p;out.pureNormalWindows+=+normal;out.mixedWindows+=+mixed;
  const m=take(row);if(!m?.metrics){out.unavailable.push(row.key??row.id);continue;}
  out.produced++;out.incompatibleFullReference+=+(m.pairedCapability==='no-compatible-full-reference');
  const a=m.metrics;out.selected+=a.selectedPositive;out.hit3+=a.hit3;out.hit10+=a.hit10;out.worst3+=a.worstHit3;out.worst10+=a.worstHit10;out.rr+=a.worstReciprocal;
  out.normal3+=a.negative3;out.normal10+=a.negative10;out.mixed3+=a.mixed3;out.mixed10+=a.mixed10;out.allNonTargets3+=a.nonTarget3;out.allNonTargets10+=a.nonTarget10;
  const opt=m.optional??{},u=out.optional;u.available+=+(opt.available===true);u.unavailable+=+(opt.available!==true);
  u.nonTargetPaths+=opt.nonTargetPaths??0;u.nonTargetReceivers+=opt.nonTargetReceivers??0;u.unassigned+=opt.unresolvedPathRows??0;
  if(normal){u.pureNormalPaths+=opt.nonTargetPaths??0;u.pureNormalReceivers+=opt.nonTargetReceivers??0;}
  if(mixed){u.mixedPaths+=opt.nonTargetPaths??0;u.mixedReceivers+=opt.nonTargetReceivers??0;}
  for(const t of (m.targets??[]).filter(x=>x.positive)){const why=t.rank?'ranked':t.pairReason??t.reason??t.state??'missing';
   out.states[why]=(out.states[why]??0)+1;if(t.rank)out.ranked.push({key:row.key??row.id,id:t.id,rank:t.rank,tie:t.tie});}
 }
 out.conservativeMRR=out.positive?out.rr/out.positive:null;return out;
}
export function diff(rows,left,right){
 const d={gains3:[],gains10:[],lost3:[],lost10:[],admitted:[],displaced:[],increasedTopReview:[],increasedExpanded:[],expandedUnavailableBefore:[],noComparison:[]};
 for(const r of rows){
  const a=left(r),b=right(r),label=r.key??r.id;if(!a?.metrics||!b?.metrics){d.noComparison.push(label);continue;}
  for(const t of a.targets.filter(x=>x.positive)){
   const u=b.targets.find(x=>x.id===t.id);if(!t.selected&&u.selected)d.admitted.push(label);
   for(const k of [3,10]){const before=t.tie&&t.tie[1]<=k,after=u.tie&&u.tie[1]<=k;
    if(!before&&after)d['gains'+k].push(label);if(before&&!after)d['lost'+k].push(label);}
  }
  for(const k of ['negative3','negative10','mixed3','mixed10'])if(b.metrics[k]>a.metrics[k])d.increasedTopReview.push({key:label,metric:k,before:a.metrics[k],after:b.metrics[k]});
  const normalOrMixed=r.positive.includes(false);
  if(normalOrMixed)for(const k of ['nonTargetPaths','nonTargetReceivers']){
   if((b.optional?.[k]??0)>(a.optional?.[k]??0))d.increasedExpanded.push({key:label,metric:k,before:a.optional?.[k]??0,after:b.optional[k],beforeViewAvailable:a.optional?.available===true});
  }
  if(normalOrMixed&&b.optional?.available&&!a.optional?.available)d.expandedUnavailableBefore.push(label);
  const positive=new Set(a.targets.filter(t=>t.positive).map(t=>t.id));
  for(const id of b.entry?.displaced??[])d.displaced.push({key:label,id,oldRank:a.order?.indexOf(id)+1||null,positive:positive.has(id)});
 }
 return d;
}
export function acquisition(rows,arm){
 const entries=rows.map(r=>r.capture?.[arm]).filter(Boolean),cost=entries.map(x=>x.local);
 const sums=k=>distribution(cost.map(c=>c[k])),browser=entries.map(x=>x.browser);
 return {arms:entries.length,savedHeaps:entries.reduce((n,x)=>n+x.heapCount,0),rawHeapBytes:entries.reduce((n,x)=>n+x.heapBytes,0),
  snapshotCDPCalls:entries.reduce((n,x)=>n+(x.ordinary?.byMethod?.['HeapProfiler.takeHeapSnapshot']?.calls??0),0),probeCalls:sums('calls'),responses:sums('responses'),
  responsePayloadBytes:sums('responseBytes'),requestPayloadBytes:sums('requestBytes'),responseRows:sums('responseRows'),ownerEnumerationRows:sums('enumerationRows'),listenerRows:sums('listenerRows'),
  capturedEventBytes:sums('eventBytes'),sumMethodMs:distribution(cost.map(c=>Object.values(c.byMethod).reduce((n,x)=>n+x.ms,0))),armMs:distribution(entries.map(e=>e.ms)),
  collectorPeakKiB:distribution(entries.map(e=>e.nodePeakKiB)),largestMeasuredBrowserProcessPeakKiB:distribution(browser.map(e=>e.maxIndividualPeakKiB)),
  browserTreeSampleKiB:distribution(browser.map(e=>e.sampledTotalKiB)),unmeasuredBrowser:browser.filter(e=>e.status!=='measured').length,
  ordinaryCDPCalls:distribution(entries.map(e=>e.ordinary?.calls)),ordinarySnapshotNotificationBytes:distribution(entries.map(e=>e.ordinary?.eventBytes))};
}
