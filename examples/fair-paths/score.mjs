import {createHash} from 'node:crypto';
export const digest = input => createHash('sha256').update(input).digest('hex');
export const fingerprint = value => digest(JSON.stringify(value));
function tie(row) {
  return [row.growthBasis === 'registered-listener-cohort', row.consecutiveCloses, row.recentGrowth, row.growthBasis === 'direct-holder'].join('/');
}
function pathState(instance, row, present) {
  if (!instance) return present ? 'not-selected' : 'absent-at-followup';
  if (row?.rank) return 'ranked';
  if (!present) return 'absent-at-followup';
  if (row?.reason !== 'no-supported-strong-path') return row?.reason ?? 'unranked-other';
  const {outcome,stopReason,path,witnessPath} = instance.path;
  if (path || witnessPath) return 'literal-path-unsupported';
  if (outcome === 'incomplete') return 'search-incomplete/' + stopReason;
  return 'no-path-under-policy';
}
export function score(raw,spec,labels,presence) {
  if (!raw.report) return raw;
  const {report,markdownHash,ms,exit,status}=raw, r=report.retentionRanking;
  const instances=new Map(report.groups.flatMap(g=>g.instances.map(v=>[v.nodeId,v])));
  const rows=[...r.ranked,...r.unranked], order=r.ranked.map(v=>v.nodeId);
  const targets=labels.map((id,i)=>{
    const row=rows.find(x=>x.nodeId===id), instance=instances.get(id), literal=instance?.path;
    const peers=row?.rank?r.ranked.filter(x=>tie(x)===tie(row)):[], route=literal?.path??literal?.witnessPath;
    return {id,positive:spec.positive[i],present:presence[i],selected:!!instance,rank:row?.rank??null,
      tie:peers.length?[peers[0].rank,peers.at(-1).rank]:null,reason:row?.reason??null,state:pathState(instance,row,presence[i]),
      path:literal?.outcome??null,stop:literal?.stopReason??null,edges:route?.edges.map(e=>[e.source.id,e.type,e.nameOrIndex,e.target.id])??null,
      repeated:row?.observations??null};
  });
  const positive=targets.filter(x=>x.positive), bystanders=targets.filter(x=>!x.positive);
  const at=(xs,k)=>xs.filter(x=>x.rank!==null&&x.rank<=k).length;
  const worst=k=>positive.filter(x=>x.tie&&x.tie[1]<=k).length;
  const misc=k=>Math.min(k,order.length)-at(positive,k);
  const normalized={...report};delete normalized.resources;
  const canonical=[...instances].sort((a,b)=>a[0]-b[0]);
  const paths=canonical.map(([id,v])=>[id,v.path]);
  const selected=canonical.map(([id])=>id);
  return {status,exit,ms,markdownHash,reportStatus:report.status,evidenceHash:fingerprint(normalized),
    rankingHash:fingerprint(r),pathsHash:fingerprint(paths),orderedHash:fingerprint(order),selectedHash:fingerprint(selected),
    selected,order,coverage:{selectedTotal:selected.length,selectedGroups:r.scope.selectedGroupCount,omittedGroups:r.scope.omittedGroupCount,
      omittedInGroups:r.scope.omittedInstanceCountInSelectedGroups,unrankedUnknown:r.unranked.filter(x=>x.status==='unknown').length},
    unknown:r.anomalyAssessment.status==='unknown',targets,
    resources:{elapsedMs:report.resources.elapsedMs,maxRssKiB:report.resources.maxRssKiB,
      charged:report.completeness.examinedEdges,cap:report.completeness.pathEdgeBudget,forward:report.completeness.sharedSearch.forward.examinedEdges,
      reverse:report.completeness.sharedSearch.fallback.examinedEdges,incomplete:report.completeness.pathIncompleteCount,
      unavailable:report.completeness.pathUnavailableCount,witnesses:report.completeness.witnessPathCount},
    metrics:{positive:positive.length,hit3:at(positive,3),hit10:at(positive,10),worstHit3:worst(3),worstHit10:worst(10),
      worstReciprocal:positive.reduce((a,t)=>a+(t.tie?1/t.tie[1]:0),0),negative3:positive.length?0:misc(3),negative10:positive.length?0:misc(10),
      mixed3:positive.length&&bystanders.length?misc(3):0,mixed10:positive.length&&bystanders.length?misc(10):0,
      normalLabel3:at(bystanders,3),normalLabel10:at(bystanders,10),nonTarget3:misc(3),nonTarget10:misc(10)}};
}
