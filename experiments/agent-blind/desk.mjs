import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash } from '../../src/config.mjs';
import { read, save } from '../../toolbox/lib.mjs';
import { base, budget, charge, seal, ticket } from './study.mjs';
import { material } from './materials.mjs';

const now=Date.now(),[id,op]=process.argv.slice(2);
const parent=ticket(id),meta=read(join(parent,'meta.json'));
const dir=join(base,meta.session);
const log=join(parent,'access.jsonl'),answer=join(parent,'submission.json');
const rows=existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(s=>JSON.parse(s)):[];
const start=rows[0]?.at??now, prepay=rows[0]?.prepay??charge(read(join(dir,'session.json')),meta.arm);
const remain=()=>budget.seconds*1000-(Date.now()-start)-prepay;
const left=budget.bytes-rows.reduce((n,r)=>n+r.bytes,0);
function stop(s){console.log(s);process.exit();}
if (existsSync(answer)) stop('Already sealed');
if (rows.length===0 && op!=='open') stop('Use open first');
const raw=(op==='open'||process.stdin.isTTY?'':readFileSync(0,'utf8')).trim()||'{}';
let a;
try {a=JSON.parse(raw);}
catch {stop('Invalid JSON, use UTF-8 stdin');}
if(op==='submit') {
  if (!Array.isArray(a.top)||a.top.length>3||!Array.isArray(a.edits)||Buffer.byteLength(raw)>budget.submission)
    stop('Expected top array (<=3), edits array and <=12 KiB JSON');
  const missing=({A:[],B:['mem'],C:['mem','probe'],D:['mem','probe','safe']})[meta.arm]
    .filter(cmd=>!rows.some(r=>r.op===cmd && r.valid && !r.args?.again && !r.args?.skip));
  if (missing.length && rows.length<budget.reads && remain()>0 && left>160) stop('First use '+missing.join(' '));
  const ms=now-start+prepay;
  save(answer,{at:now,ms,missing,within:ms<=budget.seconds*1000 && !missing.length,
    answer:a,sha:hash(raw),size:Buffer.byteLength(raw)});
  stop(id+' sealed '+ms+'ms');
}
if (rows.length>=budget.reads || remain()<=0 || left<160) stop('No more reads. Submit now.');
const next=rows.length+1;
const used=rows.some(x=>x.op===op && (op!=='mem'||x.args?.again));
let value,valid=true;
try {
  if (used && !a.skip && (op==='probe'||op==='safe'||op==='mem' && a.again)) throw Error('duplicate');
  const {sha,files}=seal(meta.q);
  assert.equal(sha,meta.input);
  value=await material(meta,dir,parent,op,a,files);
} catch {valid=false; value='Invalid or unavailable request. Check command, file, regex and one-use limits.';}
const msg=typeof value==='string'?value:JSON.stringify(value);
const skip=Math.max(0,Number(a.skip)||0);
let body=msg.slice(skip,skip+16000);
const cap=Math.min(16384,left)-150;
while (Buffer.byteLength(body)>cap) body=body.slice(0,Math.floor(body.length*0.92));
if (remain()<=0) body='Time exhausted';
const more=skip+body.length<msg.length?' next skip='+String(skip+body.length):'';
const response='['+next+'/'+budget.reads+'; '+Math.floor(remain()/1000)+'s left; ~'+
 Math.floor((left-Buffer.byteLength(body)-150)/1024)+'KiB left'+more+']\n'+body+'\n';
const bytes=Buffer.byteLength(response);
assert(bytes<=left);
writeFileSync(log,JSON.stringify({at:now,prepay,op,args:a,valid,bytes,sha:hash(response),ms:Date.now()-now})+'\n',{flag:'a'});
process.stdout.write(response);
