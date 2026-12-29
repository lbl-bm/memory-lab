// Run locally from the original checkout after export. Emit only compact, non-identifying receipts.
import {existsSync,readFileSync,statSync} from 'node:fs';
import {checksum} from '../agent-blind/study.mjs';
import {verifyPair} from '../ablation/record.mjs';
import {read,root,digest,files} from '../../toolbox/lib.mjs';
import {verifySession} from '../../toolbox/review.mjs';
import {join,dirname} from 'node:path';
import {load} from './summary.mjs';
import {sourcePages} from './pages.mjs';
import assert from 'node:assert/strict';
const profiles=new Set(),isolates=new Set(),hashes=new Set();
const frozen=read(join(root,'experiments/refutation/frozen.json'));
const data=[],all=[],pilotRepairs=[];
const local=join(root,'runs/scale/runs/refutation');
for(const q of ['P1','P2','P3']){
 const base=join(local,q),s=load(q);
 const counts={id:q,controls:0,default:0,check:0,trace:0,draft:0,final:0,audit:0,pilot:0,failures:[]};
 const session=(kind,dir,sha)=>{
    const path=join(dir,'session.json');
    assert.equal(digest(path),sha);
    assert(!hashes.has(sha));
    hashes.add(sha);
    const r=read(path);
    assert.equal(r.tool.digest,frozen.tool);
    assert(!existsSync(join(dir,'scratch')));
    if(r.status!=='completed'){
      counts.failures.push({kind,sha,stage:r.stage,clean:r.temporaryProfileRemoved});return;
    }
    assert(r.sandbox&&r.temporaryProfileRemoved&&r.profile&&r.isolate);
    assert(!profiles.has(r.profile)&&!isolates.has(r.isolate));
    profiles.add(r.profile);isolates.add(r.isolate);
    assert.equal(r.chrome,frozen.budget.chrome);
    verifySession(dir);
    counts[kind]++;
 };
 const repair=(dir,kind,rec)=>{
   const path=join(dir,'assess',rec.alias),score=read(join(path,'score.json'));
   if(score.receipt){
     assert.equal(score.receipt,rec.repair.receipt);
     session(kind,join(path,score.session),score.receipt);
     if(kind==='pilot'){
       const {status,receipt,retained,peer,reopen,reasons}=score;
       const r=read(join(path,score.session,'session.json'));
       assert.equal(status,rec.repair.status);
       pilotRepairs.push({id:q,status,receipt,retained,peer,behavior:r.peer,reopen,reasons});
     }
   }
 };
 for(const side of ['old','fixed']){
    const c=s.controls[side];session('controls',dirname(join(base,'private',c.file)),c.sha);
 }
 const idx=read(join(base,'grade/index.json'));
 for(const g of s.groups){
    const r=s.records.find(x=>x.round===g.round);
    const m=read(join(local,'desks',idx[r.alias].id,'meta.json'));
    session('default',join(base,'runs',m.prefetch,g.session),g.sha);
 }
 for(const r of s.records){
    repair(base,'draft',r.before);repair(base,'final',r);
    for(const [op,x] of Object.entries(r.evidence)){
      if(x.sha){
        const d=join(local,'desks',idx[r.alias].id,op);
        session(op,join(d,read(join(d,'outcome.json')).session),x.sha);
      }
    }
 }
 for(const g of read(join(base,'audit.json')).groups)for(const side of ['old','fixed']){
   const r=g[side];if(r.session)session('audit',join(base,'audits',r.session),r.sha);
 }
 if(s.pilot)for(const r of s.pilot.records)repair(join(base,'pilot'),'pilot',r);
 all.push(counts);
 const pub=join(base,'public');
 const source=read(join(base,'sources.json'));
 assert.equal(source.sha,checksum(files(pub).map(f=>[f,digest(join(pub,f))])));
 const sizes=source.files.filter(f=>!/^demo\./.test(f)).map(f=>statSync(join(pub,'app',f)).size);
 // Descriptive review of the one non-ceiling case only. These anchors come
 // from the private source key. Neither the locator nor scoring uses them.
 const pages=sourcePages(join(pub,'app'),source.files,frozen.budget);
 const sites=[['esm/vs/editor/contrib/wordHighlighter/browser/wordHighlighter.js',640],
   ['esm/vs/base/common/map.js',8]];
 for(const stage of ['pilot','']){
   const dir=join(base,stage),deck=read(join(dir,'deck.json'));
   const members=[];
   for(const t of deck){
     const desk=join(local,'desks',t);
     const m=read(join(desk,'meta.json'));
     const log=readFileSync(join(desk,'reads.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
     const {boundary}=verifyPair(desk,frozen.budget,undefined,true);
     const filesViewed=new Set(log.filter(r=>r.op==='view').map(r=>r.a.file));
     const returned=r=>r.reduce((a,b)=>a+b.bytes,0);
     members.push({sha:digest(join(desk,'answer.json')),arm:m.arm,round:m.round,opened:log[0].at,
       submitted:read(join(desk,'answer.json')).at,reads:log.length,views:filesViewed.size,
       bytes:returned(log),before:returned(log.slice(0,boundary)),evidence:returned(log.filter(r=>['services','mem','trace','check'].includes(r.op))),
       sourcePages:q==='P1'?pages(log,m,boundary,sites):undefined});
   }
   data.push({id:q,stage:stage||'formal',files:sizes.length,sourceBytes:sizes.reduce((a,b)=>a+b,0),source:digest(join(base,'sources.json')),members});
 }
}
console.log(JSON.stringify({sessions:hashes.size,profiles:profiles.size,isolates:isolates.size,cases:all,pilotRepairs,coverage:data},null,2));
