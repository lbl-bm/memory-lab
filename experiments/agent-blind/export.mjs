import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { digest, read, save } from '../../toolbox/lib.mjs';
import { summary, verifySession } from '../../toolbox/review.mjs';
import { base, budget, charge, seal, text, ticket } from './study.mjs';
import { score } from './score.mjs';

const grades=join(base,'grade'), index=read(join(grades,'index.json'));
const sessions=[],profiles=new Set(),isolates=new Set();
const rows=[], questions=[];
function check(dir,q,kind,stamp) {
  const r=verifySession(dir), sha=digest(join(dir,'session.json'));
  if (stamp) assert.equal(sha,stamp);
  assert(!profiles.has(r.profile) && !isolates.has(r.isolate));
  profiles.add(r.profile);isolates.add(r.isolate);
  assert.equal(r.chrome,budget.chrome);
  assert.equal(r.tool.digest,budget.tool);
  assert.equal(r.tool.node,budget.node);
  const {retained,peerAlive,peerBehavior,reopen,observedPaths,joined,dom}=summary(r);
  sessions.push({q,kind,mode:r.mode,started:r.started,script:r.project.scriptHash,scenario:r.project.scenarioHash,
    sha,retained,peerAlive,peerBehavior,reopen,observedPaths,joined,dom,
    elapsedMs:r.elapsedMs,browserMs:r.browserMs,heapDefaultMs:r.heap?.defaultMs,heapQueryMs:r.heap?.queryMs,
    groups:r.heap?.defaultGroups,snapshots:r.shots.length});
  return r;
}
for (const q of [...new Set(Object.keys(index).map(alias=>alias.split('-')[0]))].sort()) {
  const admission=read(join(base,'admit',q+'.json'));
  assert.equal(seal(q).sha,admission.sha);
  const references=[];
  for (const row of admission.rows) {
    const r=check(join(base,'admit',admission.start,row.file),q,row.kind+'-'+row.round,row.sha);
    if(row.kind==='public') references[row.round]=r;
  }
  const votes=read(join(grades,q+'-votes.json'));
  const proof=read(join(grades,q+'-review.json'));
  questions.push({q,seal:admission.sha,judging:admission.judging,claims:digest(join(grades,q+'-claims.json')),
    votes:digest(join(grades,q+'-votes.json'))});
  for (const [alias,{id,sha}] of Object.entries(index)) {
    if (!alias.startsWith(q+'-')) continue;
    assert(admission.deck.includes(id));
    const dir=ticket(id),{arm,round,session}=read(join(dir,'meta.json'));
    assert.equal(q,read(join(dir,'meta.json')).q);
    const ref=references[round];
    assert.equal(ref.profile,read(join(base,session,'session.json')).profile);
    const f=join(dir,'submission.json'), access=join(dir,'access.jsonl');
    const reply=existsSync(f)?read(f):null;
    assert.equal(sha,digest(reply?f:join(dir,'no-submission.json')));
    const logs=existsSync(access)?text(access).trim().split('\n').map(s=>JSON.parse(s)):[];
    const prepaidMs=charge(ref,arm);
    const bytes=logs.reduce((n,r)=>n+r.bytes,0);
    assert(bytes<=budget.bytes && logs.length<=budget.reads);
    assert(logs.every(x=>x.prepay===prepaidMs));
    if (reply) {
      assert.equal(reply.ms,reply.at-logs[0].at+prepaidMs);
      assert(reply.size<=budget.submission);
      assert.equal(reply.within,reply.ms<=budget.seconds*1000&&!reply.missing.length);
    }
    const tools=logs.filter(x=>['mem','probe','safe','dom'].includes(x.op));
    const toolMs=tools.reduce((n,x)=>n+x.ms,prepaidMs);
    const extra=[];
    for (const d of readdirSync(dir).filter(d=>d.startsWith('session-'))) {
      const path=join(dir,d);
      if (read(join(path,'session.json')).status==='completed') {
        const r=check(path,q,alias);
        const registrations=r.facts.filter(f=>f.role==='retired').map(f=>r.heap.paths[f.slot].registrations??[]);
        extra.push({mode:r.mode,subjects:summary(r).subjects,groups:r.heap.defaultGroups,
          certain:registrations.filter(reg=>reg.some(entry=>entry.certain)).length,
          withSite:registrations.filter(reg=>reg.some(entry=>entry.certain&&entry.site)).length,
          tagged:r.probe?.top.length,retained:summary(r).retained,paths:summary(r).observedPaths});
      } else extra.push({failed:true});
    }
    const safe=existsSync(join(dir,'static.json'))?read(join(dir,'static.json')):null;
    const vote=votes[alias], audit=proof[alias];
    assert(vote && audit && [null,1,2,3].includes(vote.rank) && typeof vote.peerBlame==='boolean');
    assert(['none','partial','holder','source'].includes(audit.evidence));
    const repair=read(join(base,'repairs',alias,'outcome.json'));
    assert.equal(repair.sha,sha);
    if(repair.session) check(join(base,repair.session),q,alias+'-patch',repair.receipt);
    const claim=vote.rank?reply?.answer.top[vote.rank-1]:null;
    if (vote.rank) assert(claim);
    rows.push({q,alias,arm,round,reply:sha,access:existsSync(access)?digest(access):null,at:reply?.at,
      within:!!reply?.within,ms:reply?.ms??null,prepaidMs,toolMs,calls:logs.length,bytes,
      use:tools.map(t=>[t.op,t.ms,t.bytes]),extra,staticHints:safe?.projection.hints.length??null,
      safeAttempt:tools.some(t=>t.op==='safe'),rank:vote.rank,peerBlame:vote.peerBlame,
      hit:!!(reply?.within && vote.rank && !vote.peerBlame),file:claim?.file,line:claim?.line,
      evidence:audit.evidence,watch:audit.watch,patch:repair.status,repaired:repair.status==='passed' && audit.legitimate===true});
  }
}
rows.sort((a,b)=>a.q.localeCompare(b.q)||a.round-b.round||a.arm.localeCompare(b.arm));
const report={budget,questions,score:score(rows),rows,sessions};
save(process.argv[2],report);
console.log(JSON.stringify(report.score,null,2));
