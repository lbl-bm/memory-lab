import {createHash} from 'node:crypto';
export const digest=b=>createHash('sha256').update(b).digest('hex');
export const hash=x=>digest(JSON.stringify(x));
function tier(r){
  if(r.growthBasis==='paired-public-action')return 'paired';
  return [r.growthBasis==='registered-listener-cohort',r.consecutiveCloses,r.recentGrowth,r.growthBasis==='direct-holder'].join('/');
}
export function score(run,labels,positive,presence){
  if(!run.report)return run;
  const {report,...info}=run,r=report.retentionRanking,p=report.pairedWorkflow;
  const groups=report.groups??[],members=new Map(groups.flatMap(g=>g.instances.map(v=>[v.nodeId,v])));
  const byId=new Map([...r.ranked,...r.unranked].map(v=>[v.nodeId,v]));
  const targets=labels.map((id,i)=>{
    const found=byId.get(id),a=members.get(id),peers=found?.rank?r.ranked.filter(v=>tier(v)===tier(found)):[],d=p?.decisions.find(d=>d.usualReceiver===id);
    return {id,positive:positive[i],present:presence[i],selected:!!found,rank:found?.rank??null,tie:peers.length?[peers[0].rank,peers.at(-1).rank]:null,
      reason:found?.reason??null,basis:found?.growthBasis??null,pathOutcome:a?.path?.outcome??null,pathStop:a?.path?.stopReason??null,
      pairDecision:d?.status??p?.status??null,pairReason:d?.reason??p?.reason??null,
      state:found?.rank?'ranked':!presence[i]?'absent-at-followup':!found?'not-selected':p?.reason??d?.reason??found?.reason??'unranked'};
  });
  const pos=targets.filter(t=>t.positive),neg=targets.filter(t=>!t.positive);
  const at=(xs,k)=>xs.filter(t=>t.rank&&t.rank<=k).length,cons=k=>pos.filter(t=>t.tie&&t.tie[1]<=k).length;
  const misc=k=>Math.min(k,r.ranked.length)-at(pos,k);
  const ids=[...byId.keys()].sort((a,b)=>a-b),order=r.ranked.map(x=>x.nodeId),raw={...report};delete raw.resources;
  return {...info,reportStatus:report.status,rankStatus:r.status,anomaly:r.anomalyAssessment.status,order,selected:ids,selectionHash:hash(ids),orderHash:hash(order),
    rankingHash:hash(r),evidenceHash:hash(raw),counts:{selectedGroups:r.scope.selectedGroupCount,omittedGroups:r.scope.omittedGroupCount,omittedInGroups:r.scope.omittedInstanceCountInSelectedGroups},
    originalOrder:report.singleArmOrder??null,targets,paired:p??null,
    resources:{r4Worker:report.resources,pairedWorker:report.pairedResources??null,pathEdges:report.completeness?.examinedEdges??null},
    metrics:{positive:pos.length,selectedPositive:pos.filter(t=>t.selected).length,hit3:at(pos,3),hit10:at(pos,10),worstHit3:cons(3),worstHit10:cons(10),
      worstReciprocal:pos.reduce((v,t)=>v+(t.tie?1/t.tie[1]:0),0),negative3:pos.length?0:misc(3),negative10:pos.length?0:misc(10),
      mixed3:pos.length&&neg.length?misc(3):0,mixed10:pos.length&&neg.length?misc(10):0,nonTarget3:misc(3),nonTarget10:misc(10),
      labelledNormal3:at(neg,3),labelledNormal10:at(neg,10),visible:r.ranked.length}};
}
