import {parse} from '../lib.mjs';
import {id} from './client.mjs';
import {readJournal} from './read.mjs';

const kinds=(events,type)=>events.filter(e=>e.type===type);
const count=(rows,fn)=>rows.filter(fn).length;
function costs(items){
  const interval=[],rounds=new Set();
  const keys=['elapsedMs','blockingMs','reads','trials','edits','input','output','cached','reasoning'];
  const known=Object.fromEntries(keys.map(k=>[k,0])),totals={};
  for(const w of items){
    for(const k of keys){
      const value=w[k]??w.usage?.[k];
      if(value==null)continue;
      known[k]++;
      totals[k]=(totals[k]??0)+value;
    }
    if(w.roundId)rounds.add(w.roundId);
    if(w.started&&w.elapsedMs!==null)interval.push([Date.parse(w.started),w.elapsedMs]);
  }
  let end=-Infinity,union=0;
  for(const [begin,duration] of interval.sort((a,b)=>a[0]-b[0])){
    union+=Math.max(0,begin+duration-Math.max(begin,end));
    end=Math.max(end,begin+duration);
  }
  return {items:items.length,rounds:rounds.size,timed:interval.length,unionMs:interval.length?union:null,known,totals};
}
const decisions=rows=>({confirmed:count(rows,h=>h.truth==='confirmed'),refuted:count(rows,h=>h.truth==='refuted'),
  unknown:count(rows,h=>h.truth==='unknown'),redundant:count(rows,h=>h.relevance==='redundant')});
function summarize(events){
  const submissions=kinds(events,'submission'),checks=kinds(events,'check');
  const delivered=kinds(events,'delivery').filter(e=>e.state==='context-ack');
  const assessments=kinds(events,'assessment');
  const revised=new Set(assessments.map(e=>e.supersedes));
  const considered=assessments.filter(e=>!revised.has(e.eventId));
  const hints=new Map(),ack=new Set(delivered.flatMap(e=>e.visibleHintIds));
  for(const c of checks)for(const hint of c.hints){
    const key=id(c.submissionId,c.basis,hint.mechanismId);
    if(!hints.has(key))hints.set(key,{submissionId:c.submissionId,basis:c.basis,ids:[],seen:false});
    const group=hints.get(key);
    group.ids.push(hint.hintId);
    if(ack.has(hint.hintId))group.seen=true;
  }
  const claims=[...hints.values()];
  for(const h of claims){
    const rows=considered.filter(e=>h.ids.includes(e.hintId));
    const votes=new Set(rows.map(e=>e.truth)),relevance=new Set(rows.map(e=>e.relevance));
    h.truth=votes.size===1?rows[0].truth:'unknown';
    h.relevance=relevance.size===1?rows[0].relevance:'unknown';
  }
  const work=[...new Map(kinds(events,'work').map(w=>[w.workId,w])).values()];
  const wrong=new Set(claims.filter(h=>h.seen&&h.truth==='refuted').flatMap(h=>h.ids.filter(v=>ack.has(v))));
  const related=work.filter(w=>w.hintIds.some(v=>wrong.has(v)));
  const direct=w=>w.attribution==='direct'&&w.hintIds.every(v=>wrong.has(v))&&!!w.evidenceRef;
  const independent=kinds(events,'verification').filter(e=>e.independent===true&&e.targetIdentity==='pass'&&
    e.exited==='pass'&&e.normalBehavior==='pass'&&e.peer==='pass'&&e.reopen==='pass'&&e.generations===3);
  const outcome=sub=>{
    const rows=independent.filter(e=>e.submissionId===sub?.submissionId);
    return rows.length&&new Set(rows.map(r=>r.verdict)).size===1?rows[0].verdict:'unknown';
  };
  const first={released:0,retained:0,unknown:0},rescue={eligible:0,explicitChange:0,recovered:0,finalUnknown:0};
  const tickets=[...new Set(submissions.map(e=>e.ticketId))];
  for(const ticket of tickets){
    const versions=submissions.filter(s=>s.ticketId===ticket);
    const roots=versions.filter(s=>!s.parentId),start=roots[0];
    const verdict=roots.length===1?outcome(start):'unknown';
    first[verdict==='released'||verdict==='retained'?verdict:'unknown']++;
    if(verdict!=='retained')continue;
    const relevant=claims.filter(h=>h.seen&&h.submissionId===start.submissionId&&h.basis.startsWith('post-')&&
      h.truth==='confirmed'&&h.relevance==='actionable');
    if(!relevant.length)continue;
    rescue.eligible++;
    const final=kinds(events,'close').findLast(e=>e.ticketId===ticket&&e.reason==='delivered');
    const last=versions.find(s=>s.submissionId===final?.finalSubmissionId);
    if(outcome(last)==='unknown')rescue.finalUnknown++;
    const changes=kinds(events,'followup').filter(f=>f.submissionId===start.submissionId&&f.modified===true&&
      f.attribution==='explicit'&&f.evidenceRef&&f.hintIds.some(v=>ack.has(v)&&relevant.some(h=>h.ids.includes(v))));
    if(!changes.length)continue;
    rescue.explicitChange++;
    const lineage=new Set();
    for(let n=last;n&&!lineage.has(n.submissionId);n=versions.find(v=>v.submissionId===n.parentId))lineage.add(n.submissionId);
    if(outcome(last)==='released'&&changes.some(f=>lineage.has(f.nextSubmissionId)))rescue.recovered++;
  }
  return {tickets:tickets.length,submissions:submissions.length,checks:checks.length,
    done:count(checks,e=>e.state==='done'),failed:count(checks,e=>e.state==='failed'),
    noEvidence:count(checks,e=>e.state==='no-evidence'),contextAcks:delivered.length,
    generated:decisions(claims),acknowledged:decisions(claims.filter(h=>h.seen)),first,rescue,
    cost:costs(work),independentCost:costs(work.filter(w=>w.stage==='independent')),
    falseAlarmCost:{direct:costs(related.filter(direct)),includingMixed:costs(related.filter(w=>
      direct(w)||w.attribution==='mixed'||w.attribution==='direct')),unknown:costs(related.filter(w=>w.attribution==='unknown'))}};
}

// Trial and unbound observations never enter the population of formal fixes.
// Do not collapse different tool revisions, scenarios or contracts into one rate.
export function reportJournal(journal){
  const {events,counts,issues,source}=journal;
  const groups=new Map(),submissions=kinds(events,'submission');
  for(const sub of submissions.filter(s=>s.kind==='fix')){
    const {projectId,toolHash,scenarioHash,contractHash}=sub;
    const key=id(projectId,toolHash,scenarioHash,contractHash);
    if(!groups.has(key))groups.set(key,{projectId,toolHash,scenarioHash,contractHash,records:[]});
    groups.get(key).records.push(...events.filter(e=>e.submissionId===sub.submissionId&&e.toolHash===toolHash));
  }
  return {source,counts,issues,formal:count(submissions,s=>s.kind==='fix'),hostTotal:null,
    trials:count(submissions,s=>s.kind==='trial'),observations:count(submissions,s=>s.kind==='observation'),
    groups:[...groups.values()].map(({records,...group})=>({...group,...summarize(records)}))};
}

if(process.argv[1]===import.meta.filename){
  const {directory,source}=parse(process.argv.slice(2),['directory','source']);
  console.log(JSON.stringify(reportJournal(readJournal(directory,source)),null,2));
}
