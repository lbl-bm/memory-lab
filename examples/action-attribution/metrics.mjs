export const methods=['r4','r11','r13','r14'];
export function summarize(rows,method){
  const out={windows:rows.length,positive:0,selected:0,hit3:0,hit10:0,rr:0,positiveUnranked:0,
    normal3:0,normal10:0,mixed3:0,mixed10:0,allNonTarget3:0,allNonTarget10:0,
    produced:0,nativeFullReference:0,incompatibleFullReference:0,pairUnknown:0,pairAvailable:0,anomalyUnknown:0,
    rawPaths:0,rawReceivers:0,rawOtherPaths:0,rawOtherReceivers:0,requiredPaths:0,requiredReceivers:0,
    requiredOtherPaths:0,requiredOtherReceivers:0,requiredPairs:0,unknownUnits:0,rawUnits:0,manualUnits:0,availableViews:0,unassignedPaths:0};
  for(const row of rows){
    out.positive+=row.positive.filter(Boolean).length;
    const s=row.methods[method];if(s?.status!=='produced')continue;
    out.produced++;const m=s.metrics;
    out.selected+=m.selectedPositive;out.hit3+=m.worstHit3;out.hit10+=m.worstHit10;out.rr+=m.worstReciprocal;
    out.normal3+=m.negative3;out.normal10+=m.negative10;out.mixed3+=m.mixed3;out.mixed10+=m.mixed10;
    out.allNonTarget3+=m.nonTarget3;out.allNonTarget10+=m.nonTarget10;
    out.anomalyUnknown+=+(s.anomaly==='unknown');out.pairUnknown+=+(s.pairStatus==='unknown');out.pairAvailable+=+(s.pairStatus==='compared');
    if(method==='r11'&&row.comparability){if(row.comparability.r11Full)out.nativeFullReference++;else out.incompatibleFullReference++;}
    const e=s.expanded;if(e){out.availableViews+=+(s.pairStatus==='compared');
      for(const k of ['rawPaths','rawReceivers','rawOtherPaths','rawOtherReceivers','requiredPaths','requiredReceivers','requiredOtherPaths','requiredOtherReceivers','requiredPairs','rawUnits','unassignedPaths'])out[k]+=e[k];
      out.unknownUnits+=e.unknown;out.manualUnits+=e.requiredUnits;}
  }
  out.positiveUnranked=out.positive-rows.reduce((n,r)=>n+(r.methods[method]?.targets?.filter(t=>t.positive&&t.rank).length??0),0);
  out.conservativeMRR=out.positive?out.rr/out.positive:null;
  return out;
}
export function gaps(rows,left,right){
  const losses=[],gains=[],reviews=[],increasedTop=[],uncertain=[];
  for(const r of rows){
    const l=r.methods[left],n=r.methods[right],key=r.set+'/'+r.id;
    if(!l?.metrics||!n?.metrics){uncertain.push(key);continue;}
    for(const [i,t] of n.targets.entries())if(t.positive){
      for(const k of [3,10]){
        const before=(l.targets[i]?.tie?.[1]??Infinity)<=k,after=(t.tie?.[1]??Infinity)<=k;
        if(before!==after)(before?losses:gains).push({key,role:i,k,before:l.targets[i]?.tie??null,after:t.tie});
      }
    }
    for(const f of ['negative3','negative10','mixed3','mixed10','nonTarget3','nonTarget10'])
      if(n.metrics[f]>l.metrics[f])increasedTop.push({key,metric:f,delta:n.metrics[f]-l.metrics[f]});
    if(l.expanded&&n.expanded)for(const f of ['requiredOtherPaths','requiredOtherReceivers','requiredPairs']){
      const a=n.expanded[f]-l.expanded[f];if(a)reviews.push({key,metric:f,delta:a});
    }
  }
  return {losses,gains,reviews,increasedTop,uncertain};
}
export function distribution(arr){
  const values=arr.filter(Number.isFinite).sort((a,b)=>a-b),n=values.length;
  if(!n)return {n};return {n,min:values[0],median:(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2,
    p95:values[Math.ceil(n*.95)-1],max:values.at(-1),sum:values.reduce((a,b)=>a+b,0)};
}
export function behavior(rows){
  const get=id=>rows.find(r=>r.id===id),checks=[];
  for(const item of rows){
    const a=item.oracle?.usualPublic,b=item.oracle?.referencePublic;
    if(!a||!b){checks.push({id:item.id,valid:false,missing:'public action measurement'});continue;}
    const expected={N1:[true,false,false,false],N2:[false,false,false,false],N3:[true,false,true,false],
      N4:[true,false,true,false],N5:[true,false,true,false],N6:[true,true,false,false],N7:[false,false,true,false],
      N8:[true,false,false,false],N9:[true,false,false,true]}[item.id];
    const ok=[a,b].every(v=>v.visits.length===4&&v.emissions>0&&v.visits.every(x=>x.side===expected[2]&&x.secondary===expected[3]))&&
      a.visits.every(x=>x.primary===expected[0])&&b.visits.every(x=>x.primary===expected[1]);
    const ordinaryPresence={N1:[true],N2:[false],N3:[true,true],N4:[true,true],N5:[true,true],N6:[true],N7:[false,true],N8:[true],N9:[true]}[item.id];
    checks.push({id:item.id,behavior:ok,presence:item.oracle.presence,expectedPresence:ordinaryPresence,valid:ok&&JSON.stringify(ordinaryPresence)===JSON.stringify(item.oracle.presence)});
  }
  const a=get('N3'),b=get('N4');
  const t=r=>r.audit?.observations?.find(x=>x.receiver===r.oracle.ids[0]);
  const m=r=>r.methods.r14.attribution?.uniqueChangedTransition,switched=a.capture.usual.build===b.capture.usual.build&&a.capture.reference.build===b.capture.reference.build&&
    a.oracle.usualPublic.focus!==b.oracle.usualPublic.focus&&a.capture.usual.common[0]!==b.capture.usual.common[0]&&
    t(a)?.index===m(a)&&t(b)?.index===m(b)&&m(a)!==m(b);
  return {checks,switchedSelectionOnSameBuild:switched,selectedTransitions:[m(a),m(b)],build:a.capture.usual.build};
}
