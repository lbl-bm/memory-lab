// Verify the local logs before emitting summaries. No snapshots or private paths.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {root,files,digest,read} from '../../toolbox/lib.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {checksum} from '../agent-blind/study.mjs';
import {selection,load} from './summary.mjs';
import {verifyPair} from '../../runs/rivals/record.mjs';

const local=join(root,'runs/rivals');
const {budget,tool}=read(join(root,'experiments/refutation/frozen.json'));
const registry=selection();
const profiles=new Set(),isolates=new Set(),receipts=new Set(),answers=new Set();
const cases=[];
for(const p of registry.pilots){
  const q=p.q,base=join(local,q),pub=join(base,'public'),src=join(base,'sources.json');
  const records=[],sessions=[];
  const key=read(join(base,'private/key.json'));
  const admission=read(join(base,'admission.json'));
  assert.equal(p.source,digest(src));
  assert.equal(read(src).sha,checksum(files(pub).map(f=>[f,digest(join(pub,f))])));
  assert.equal(admission.key,digest(join(root,'experiments/rivals/fixtures',q,'private/key.json')));
  function session(kind,dir,sha){
    const path=join(dir,'session.json'),r=read(path);
    assert.equal(sha,digest(path));
    assert(!receipts.has(sha));
    receipts.add(sha);
    assert.equal(r.tool.digest,tool);
    assert(!existsSync(join(dir,'scratch')));
    assert(r.sandbox&&r.temporaryProfileRemoved);
    assert.equal(r.chrome,budget.chrome);
    assert(r.profile&&!profiles.has(r.profile));
    profiles.add(r.profile);
    if(r.isolate){
      assert(!isolates.has(r.isolate));
      isolates.add(r.isolate);
    }
    if(r.status==='completed'){
      assert(r.isolate);
      verifySession(dir);
    }
    sessions.push({kind,sha,status:r.status,stage:r.stage,ms:r.elapsedMs,
      failure:r.status==='completed'?undefined:/deadline|timeout/i.test(r.error)?'timeout':'incomplete'});
    return r;
  }
  for(const side of ['old','fixed']){
    const c=admission[side];
    assert.equal(c.sha,key.admission.receipts[side].sha256);
    session('control',dirname(join(base,'private',c.file)),c.sha);
  }
  for(const phase of ['pilot','formal']){
    const pilot=phase==='pilot';
    if(!pilot&&!registry.selected.includes(q))continue;
    const dir=pilot?join(base,'pilot'):base;
    const idx=read(join(dir,'grade/index.json'));
    const study=pilot?p:load(q);
    if(!pilot){
      for(const g of study.groups){
        const m=read(join(local,'desks',idx[study.records.find(r=>r.round===g.round).alias].id,'meta.json'));
        session('default',join(dir,'runs',m.prefetch,g.session),g.sha);
      }
      for(const g of read(join(dir,'audit.json')).groups)for(const side of [g.old,g.fixed]){
        if(side.session)session('audit',join(dir,'audits',side.session),side.sha);
      }
    }
    for(const r of study.records){
      const rec=idx[r.alias],desk=join(local,'desks',rec.id),m=read(join(desk,'meta.json'));
      assert.equal(m.source,p.source);
      const {boundary}=verifyPair(desk,budget,rec.initial.sha,true);
      const answer=read(join(desk,'answer.json')),sha=digest(join(desk,'answer.json'));
      assert.equal(sha,r.sha);
      assert(!answers.has(sha));
      answers.add(sha);
      const log=readFileSync(join(desk,'reads.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
      const bytes=log.reduce((n,l)=>n+l.bytes,0);
      assert.equal(m.arm,pilot?'A':r.arm);
      const entry={phase,arm:m.arm,round:r.round,sha,initial:rec.initial.sha,opened:log[0].at,locked:log[boundary].at,
        submitted:answer.at,reads:log.length,bytes};
      if(!pilot){
        assert.deepEqual([r.reads,r.bytes],[log.length,bytes]);
        if(r.contrast){
          const x=log[boundary+1];
          assert.equal(x.op,'contrast');
          assert.deepEqual(r.contrast.plan,x.a);
          assert.equal(r.contrast.observed,answer.answer.observed);
          assert.equal(r.contrast.page,x.sha);
          entry.predicted=x.at;
          entry.nextObservation=log[boundary+2]?.at;
        }
        for(const [op,info] of Object.entries(r.evidence))if(info.sha){
          const f=join(desk,op);
          session(op,join(f,read(join(f,'outcome.json')).session),info.sha);
        }
      }
      for(const item of pilot?[r]:[r.before,r]){
        const path=join(dir,'assess',item.alias),score=read(join(path,'score.json'));
        assert.equal(score.sha,item.sha);
        assert.equal(score.status,item.repair.status);
        if(!score.receipt)continue;
        assert.equal(item.repair.receipt,score.receipt);
        const h=session(pilot?'pilot':item===r?'final':'initial',join(path,score.session),score.receipt);
        const result={receipt:score.receipt,status:score.status,retained:score.retained,
          peer:score.peer,behavior:h.peer,reopen:h.reopen};
        if(score.status==='released')assert.deepEqual([score.retained,score.peer,h.peer,h.reopen],[0,true,'checked','checked']);
        entry[item===r?'final':'initialRepair']=result;
      }
      records.push(entry);
    }
  }
  cases.push({id:q,source:p.source,records,sessions});
}
console.log(JSON.stringify({profiles:profiles.size,isolates:isolates.size,receipts:receipts.size,answers:answers.size,cases}));
