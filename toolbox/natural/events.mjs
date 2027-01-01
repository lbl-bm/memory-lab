import {id,sha} from './client.mjs';
import {checkEvidence,verification} from './evidence.mjs';

const pick=(v,allowed,fallback='unknown')=>allowed.includes(v)?v:fallback;
const count=n=>Number.isFinite(n)&&n>=0?n:null;
const list=v=>Array.isArray(v)?[...new Set(v.map(sha).filter(Boolean))].slice(0,16):[];
const time=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?new Date(s).toISOString():null;
const iso=()=>new Date().toISOString();
function work(data){
  const u=data.usage;
  if(!sha(data.workId))throw Error('work-id');
  const usage=count(u?.input)!==null&&count(u?.output)!==null?{
    input:u.input,cached:count(u.cached),output:u.output,reasoning:count(u.reasoning)}:null;
  if(usage&&(usage.cached>usage.input||usage.reasoning>usage.output))throw Error('usage');
  const evidenceRef=sha(data.evidenceRef),hintIds=list(data.hintIds);
  const attributed=evidenceRef&&hintIds.length?['direct','mixed','planned','unrelated']:['planned','unrelated'];
  return {type:'work',workId:data.workId,checkId:sha(data.checkId),roundId:sha(data.roundId),hintIds,
    stage:pick(data.stage,['agent','capture','review','trial','edit','build','independent'],'other'),
    attribution:pick(data.attribution,attributed),evidenceRef,started:time(data.started),
    elapsedMs:count(data.elapsedMs),blockingMs:count(data.blockingMs),
    reads:count(data.reads),trials:count(data.trials),edits:count(data.edits),usage,
    meter:pick(data.meter,['action','turn','ticket'])};
}
function delivery(ref,d){
  const state=pick(d.state,['context-ack','returned','late','not-sent']);
  const visible=['context-ack','returned'].includes(state)&&sha(d.visibleHash);
  return {type:'delivery',checkId:ref.checkId,state:!visible&&['context-ack','returned'].includes(state)?'unknown':state,
    visibleHash:visible||null,visibleHintIds:visible?list(d.visibleHintIds):[]};
}
function followup(ref,d){
  const hintIds=list(d.hintIds),evidenceRef=sha(d.evidenceRef),nextSubmissionId=sha(d.nextSubmissionId);
  const supported=evidenceRef&&hintIds.length&&nextSubmissionId&&d.modified===true;
  return {type:'followup',checkId:ref.checkId,hintIds,nextSubmissionId,
    modified:typeof d.modified==='boolean'?d.modified:null,evidenceRef,
    attribution:pick(d.attribution,['preplanned','temporal-only','unrelated',...supported?['explicit']:[]])};
}
function assessment(ref,d){
  const hintId=sha(d.hintId),evidenceRef=sha(d.evidenceRef),verificationId=sha(d.verificationId);
  const truth=evidenceRef&&hintId?pick(d.truth,['confirmed','refuted']):'unknown';
  const relevance=hintId?pick(d.relevance,['actionable','redundant']):
    verificationId&&evidenceRef&&d.relevance==='missed'?'missed':'unknown';
  return {type:'assessment',checkId:ref.checkId,hintId,verificationId,scope:pick(d.scope,['original'],'submitted'),
    truth,relevance,error:truth==='refuted'?pick(d.error,['legal-retention','wrong-target','wrong-path','overclaim'],null):null,
    evidenceRef,supersedes:sha(d.supersedes)};
}

// Only explicitly selected fields enter the journal. Time of collection is
// separate from time spent, and a returned response is not a context receipt.
export function events({ref,type,data:d,at},source,toolHash){
  const rows=[];
  function add(body,key,owner=ref,when=at){
    const {projectId,ticketId,submissionId,scenarioHash}=owner;
    if(![projectId,ticketId,submissionId,owner.checkId].every(sha))throw Error('invalid-id');
    const eventId=id(source,projectId,ticketId,submissionId,toolHash,body.type,key??body);
    rows.push({v:1,source,eventId,at:when,projectId,ticketId,submissionId,
      scenarioHash:sha(scenarioHash),toolHash,...body});
  }
  const record=w=>add(work(w),w.workId);
  if(type==='submission'){
    const {entry,kind,patchHash,inputHash,scriptHash,contractHash,checkId}=ref;
    add({type,entry,kind,parentId:d.parent?.submissionId??null,patchHash,inputHash,scriptHash,
      contractHash,artifactRef:d.artifactRef},ref.submissionId);
    if(d.parent){
      const old=d.parent,same=old.patchHash&&patchHash?old.patchHash===patchHash:
        old.inputHash&&inputHash?old.inputHash===inputHash:null;
      add(followup(old,{nextSubmissionId:ref.submissionId,modified:same===null?null:!same,
        attribution:'temporal-only'}),ref.submissionId,old);
    }
    const started=iso(),{check,report,exact}=checkEvidence(ref,d);
    add(check,checkId,ref,d.returnedHash?at:iso());
    if(d.returnedHash)add(delivery(ref,{state:exact?'returned':'unknown',visibleHash:d.returnedHash,
      visibleHintIds:check.hints.map(h=>h.hintId)}));
    if(kind==='trial'){
      record({workId:id('trial',ref.submissionId),stage:'trial',checkId,started:d.started,elapsedMs:d.trialMs,
        blockingMs:d.trialMs,trials:1,roundId:id('round',ref.submissionId),meter:'action'});
    }else{
      record({workId:id('review',checkId),stage:'review',checkId,started:d.started??started,
        elapsedMs:check.checkMs,blockingMs:kind==='fix'?0:check.checkMs,meter:'action'});
      if(report&&entry==='bound-after')record({workId:id('capture',check.sessionHash),stage:'capture',checkId,
        started:report.started,elapsedMs:report.elapsedMs,blockingMs:report.elapsedMs,meter:'action'});
    }
    if(kind==='fix'&&!d.returnedHash&&check.message&&check.state==='done')return {rows,offer:{
      checkId,message:check.message,responseHash:check.responseHash,hints:check.hints}};
    if(!d.returnedHash)add(delivery(ref,{state:'not-sent'}));
  }else if(type==='verification'){
    const {result,report}=verification(ref,d);
    add(result,result.verificationId);
    if(report)record({workId:id('independent',result.sessionHash),stage:'independent',
      started:report.started,elapsedMs:report.elapsedMs,meter:'action'});
  }else if(type==='delivery')add(delivery(ref,d));
  else if(type==='assessment')add(assessment(ref,d));
  else if(type==='followup')add(followup(ref,d));
  else if(type==='work')record({...d,checkId:d.checkId??(d.hintIds?.length?ref.checkId:null)});
  else if(type==='close'){
    const reason=pick(d.reason,['delivered','abandoned','interrupted']);
    add({type,reason,finalSubmissionId:reason==='delivered'?ref.submissionId:null,gaps:[]});
  }else throw Error('event-type');
  return {rows};
}
