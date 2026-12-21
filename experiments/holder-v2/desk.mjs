// Procedural blinding for source-only sessions. No network, shell or dynamic report commands.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {inside,read,root,save,digest} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';
import {budget,sources,text,valid} from '../agent-blind/study.mjs';
const base=join(root,'runs/holder-v2'), [id,op]=process.argv.slice(2);
const now=Date.now();
const stop=s=>{console.log(s);process.exit();};
if(op==='stage') {
  const q=valid(id,/^(V1|G1)$/);
  const src=inside(base,process.argv[4]),pub=join(base,q,'public');
  const list=sources(src).filter(f=>!/(?:^|\/)(?:test|testing|fixtures|mock|testdata|mocks)(?:\/|$)/i.test(f));
  const brief=text(join(pub,q==='V1'?'scenario.md':'brief.txt'))+'\n'+text(join(pub,'scenario.mjs'));
  const pack={relative:process.argv[4],list,brief,sha:hash(brief)};
  const work=join(base,'desks',q);
  mkdirSync(work,{recursive:true});
  save(join(work,'pack.json'),pack);
  console.log(q,list.length,pack.sha);
  process.exit();
}
valid(id,/^(V1|G1)-[123]$/);
const parent=join(base,'desks',id.split('-')[0]),dir=join(parent,id);
const {relative,list,brief}=read(join(parent,'pack.json'));
const src=inside(base,relative),file=join(dir,'answer.json'),log=join(dir,'reads.jsonl');
if(existsSync(file)) stop('Sealed');
const rows=existsSync(log)?text(log).trim().split('\n').map(s=>JSON.parse(s)):[];
if(!rows.length && op!=='open') stop('Open first');
const elapsed=now-(rows[0]?.at??now),left=budget.bytes-rows.reduce((n,x)=>n+x.bytes,0);
const raw=op==='open'?'{}':readFileSync(0,'utf8').trim()||'{}';
let a;
try {a=JSON.parse(raw);} catch {stop('JSON required');}
if(op==='submit') {
  if(!Array.isArray(a.top)||a.top.length>3||Buffer.byteLength(raw)>budget.submission) stop('Expected top[] and <=12KiB');
  save(file,{at:now,elapsed,within:elapsed<=budget.seconds*1000,digest:digest(log),answer:a});
  stop(id+' sealed');
}
if(rows.length>=budget.reads||elapsed>budget.seconds*1000||left<150) stop('Submit now');
function answer() {
  if(op==='open') return brief;
  if(op==='view') {
    assert(list.includes(a.file));
    const from=Math.max(1,a.from||1);
    return text(inside(src,a.file)).split('\n').slice(from-1,from-1+(a.n||70)).map((s,i)=>(i+from)+' '+s).join('\n');
  }
  const re=new RegExp(a.q??'','i');
  if(op==='files')return list.filter(f=>re.test(f)).join('\n');
  assert(op==='find'&&a.q);
  const inc=new RegExp(a.in??'','i'),lines=[];
  for(const f of list) if(inc.test(f)) {
    const raw=text(inside(src,f));
    if(!re.test(raw)&&!a.q.includes('^')&&!a.q.includes('$'))continue;
    for(const [i,l] of raw.split('\n').entries()) if(re.test(l)){
      lines.push(f+':'+(i+1)+' '+l.trim().slice(0,280));
      if(lines.length===1500)return lines.join('\n');
    }
  }
  return lines.join('\n');
}
let msg;
try {msg=answer();}catch {msg='Invalid file or regex';}
const skip=Math.max(0,Number(a.skip)||0);
let body=msg.slice(skip,skip+13000);
while(Buffer.byteLength(body)>Math.min(14000,left)-130)body=body.slice(0,Math.floor(body.length*0.95));
const more=skip+body.length<msg.length?' skip='+String(skip+body.length):'';
const out='['+(rows.length+1)+'/22 '+Math.floor((budget.seconds*1000-elapsed-(Date.now()-now))/1000)+'s '+
  Math.floor((left-Buffer.byteLength(body)-130)/1024)+'KiB left'+more+']\n'+body+'\n';
mkdirSync(dir,{recursive:true});
writeFileSync(log,JSON.stringify({op,a,at:now,bytes:Buffer.byteLength(out),sha:hash(out)})+'\n',{flag:'a'});
process.stdout.write(out);
