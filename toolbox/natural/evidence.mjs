import {join} from 'node:path';
import {hash} from '../../src/config.mjs';
import {digest,ms} from '../lib.mjs';
import {compare,repairReview,verifySession} from '../review.mjs';
import {id,sha} from './client.mjs';

function load(proof){
  if(!proof?.dir||!sha(proof.sha)||digest(join(proof.dir,'session.json'))!==proof.sha)throw Error('receipt');
  const report=verifySession(proof.dir);
  if(digest(join(proof.dir,'session.json'))!==proof.sha)throw Error('changed');
  return report;
}
const sameBuild=(ref,r)=>ref.inputHash&&ref.scriptHash&&r.project.inputHash===ref.inputHash&&
  r.project.scriptHash===ref.scriptHash&&id(r.project.id)===ref.projectId;
const safe=text=>typeof text==='string'&&text.length<4096&&
  !/(?:[a-z]:[\\/]|\\\\|https?:\/\/|[\w.-]+@[\w.-]+\.|[\da-z_-]{36,}|(?:token|secret|password|bearer|api[_-]?key)\b)/i.test(text);

// Only render telemetry from a verified session. The input message is never
// accepted from a caller. It is matched to the forwarded response by digest.
export function checkEvidence(ref,data){
  const start=performance.now(),checkId=ref.checkId;
  const empty={type:'check',checkId,basis:'none',sessionHash:null,measuredScriptHash:null,
    target:'unknown',state:'no-evidence',status:null,trigger:null,signals:[],agentRisk:[],gaps:[],
    hints:[],message:null,responseHash:null,bytes:null,checkMs:null};
  const fail=(gap,failed=false)=>({check:{...empty,gaps:[gap],state:failed?'failed':'no-evidence',checkMs:ms(start)}});
  if(!data.evidence)return fail(data.failed?'trial-failed':'missing-session',data.failed);
  try{
    const r=load(data.evidence),pre=data.pre;
    if(!ref.scenarioHash||r.project.scenarioHash!==ref.scenarioHash||id(r.project.id)!==ref.projectId)
      return fail('scenario-mismatch');
    if(!pre&&!sameBuild(ref,r))return fail('build-mismatch');
    if(pre&&(!sha(r.project.scriptHash)||!sha(r.project.inputHash)))return fail('unverified-original');
    const review=repairReview(r,{after:!pre,identity:data.identity??undefined});
    if(pre&&!data.returnedHash)review.message='原版预采，补丁效果未知。\n'+review.message;
    const target=r.facts.some(f=>f.role==='retired')?'declared':r.discovery?.candidates.length?'candidate':'none';
    const gaps=[...review.gaps];
    const basis=pre?'pre-capture':r.heap?'post-heap':'post-weak';
    const responseHash=hash(review.message),redacted=!safe(review.message);
    const exact=!data.returnedHash||data.returnedHash===responseHash;
    if(redacted)gaps.push('text-withheld');
    if(!exact)gaps.push('response-mismatch');
    const hints=review.hints.map(h=>{
      const mechanismId=id(h.claim,h.location,h.text);
      return {hintId:id(checkId,mechanismId),mechanismId,claim:h.claim,
        text:redacted?'[withheld]':h.text,location:redacted?null:h.location};
    });
    const check={...empty,basis,sessionHash:data.evidence.sha,measuredScriptHash:r.project.scriptHash,
      target,state:r.heap||target==='declared'?'done':'no-evidence',status:review.status,
      trigger:review.trigger,signals:review.signals,agentRisk:review.extra,gaps,hints,
      message:redacted?null:review.message,responseHash,bytes:Buffer.byteLength(review.message),
      checkMs:Number.isFinite(data.checkMs)&&data.checkMs>=0?data.checkMs:ms(start)};
    return {check,exact,report:r};
  }catch{return fail('invalid-session',true);}
}

export function verification(ref,data){
  const a=data.baseline,b=data.session;
  const verificationId=id(ref.submissionId,a?.sha,b?.sha,data.evidenceRef);
  const result={type:'verification',verificationId,inputHash:null,scriptHash:null,contractHash:null,
    baselineSessionHash:a?.sha??null,sessionHash:b?.sha??null,independent:null,
    targetIdentity:'unknown',exited:'unknown',normalBehavior:'unknown',peer:'unknown',reopen:'unknown',
    generations:null,retained:null,verdict:'unknown',gaps:[]};
  const gap=reason=>{result.gaps.push(reason);return {result};};
  if(!a||!b)return gap('missing-independent-session');
  if(a.sha===b.sha||b.sha===ref.evidenceHash||a.sha===ref.evidenceHash){
    result.independent=false;
    return gap('reused-session');
  }
  try{
    const before=load(a),after=load(b);
    result.inputHash=after.project.inputHash;
    result.scriptHash=after.project.scriptHash;
    result.contractHash=after.project.scenarioHash;
    if(!sameBuild(ref,after))return gap('build-mismatch');
    if(!ref.contractHash||before.project.scenarioHash!==ref.contractHash||
        result.contractHash!==ref.contractHash)return gap('contract-mismatch');
    const comparison=compare(before,after);
    result.independent=true;
    const certified=s=>data.evidenceRef&&['pass','fail'].includes(s)?s:'unknown';
    result.targetIdentity=certified(data.targetIdentity);
    result.exited=certified(data.exited);
    result.normalBehavior='pass';
    result.peer=comparison.after.peerAlive===true&&after.peer==='checked'?'pass':'unknown';
    result.reopen=after.reopen==='checked'?'pass':'unknown';
    result.generations=comparison.after.subjects;
    result.retained=comparison.after.retained;
    result.gaps=[...comparison.reasons];
    if(result.targetIdentity!=='pass')return gap('unconfirmed-target');
    if(result.exited!=='pass')return gap('unconfirmed-exit');
    if(after.lifetime?.target==='retain'&&result.retained===3&&comparison.before.retained===3&&
      result.gaps.every(s=>['no-release-contract','release-not-confirmed'].includes(s))){
      result.gaps=[];
      result.verdict='normal';
      return {result,report:after};
    }
    if(result.generations!==3||result.gaps.some(s=>s!=='release-not-confirmed'))return gap('incomplete-contract');
    if(result.retained>0)result.verdict='retained';
    else if(comparison.status==='verified-for-declared-lifetime')result.verdict='released';
    return {result,report:after};
  }catch{
    result.verdict='technical';
    return gap('invalid-independent-receipt');
  }
}
