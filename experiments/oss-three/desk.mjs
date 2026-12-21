import assert from 'node:assert/strict';
import {join} from 'node:path';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {hash} from '../../src/config.mjs';
import {read,save,inside,digest} from '../../toolbox/lib.mjs';
import {sources,text} from '../agent-blind/study.mjs';
import {display} from '../agent-blind/materials.mjs';
import {base,old,ticket,fixtures,budget} from './lib.mjs';

const now=Date.now(),[id,op]=process.argv.slice(2);
const stop=s=>{console.log(s);process.exit();};
if(id==='stage'){
  const files=sources(old).filter(f=>!/(?:^|\/)(?:test|testing|fixtures|mock|testdata|mocks)(?:\/|$)/i.test(f));
  const brief=['scenario.md','scenario.mjs'].map(f=>text(join(fixtures,'public',f))).join('\n');
  save(join(base,'sources.json'),{files,brief,sha:hash(brief)});
  stop('files '+files.length);
}
const folder=ticket(id),meta=read(join(folder,'meta.json'));
const list=read(join(base,'sources.json'));
const log=join(folder,'reads.jsonl'),sealed=join(folder,'answer.json');
const rows=existsSync(log)?text(log).trim().split('\n').map(s=>JSON.parse(s)):[];
const elapsed=()=>Date.now()-(rows[0]?.at??now)+meta.prepay;
const left=budget.bytes-rows.reduce((sum,r)=>sum+r.bytes,0);
if(existsSync(sealed))stop('Already sealed');
if(!rows.length&&op!=='open')stop('Open first');
const raw=op==='open'?'{}':readFileSync(0,'utf8').trim()||'{}';
let a;
try{a=JSON.parse(raw);}catch{stop('JSON required');}
if(op==='submit'){
  if(!Array.isArray(a.top)||a.top.length>3||!Array.isArray(a.edits)||Buffer.byteLength(raw)>budget.submission)
    stop('Expected top[] up to 3, edits[], total <=12KiB');
  const ms=elapsed(),within=ms<=budget.seconds*1000;
  save(sealed,{at:Date.now(),ms,within,log:digest(log),bytes:Buffer.byteLength(raw),answer:a});
  stop(id+' sealed '+ms+'ms');
}
if(rows.length>=budget.reads||elapsed()>=budget.seconds*1000||left<150)stop('No reads left, submit now.');
const menu=[
 'files {q?} 旧版路径，view {file,from?,n?} 起始行从1计，find {q,in?} 查代码，q/in 是忽略大小写的 JS 正则。大项目建议 in 限定相对路径。skip 是所有返回的分页字符偏移。',
 ...(meta.arm!=='A'?['mem {} 读取未标注的 Meta MemLab 默认三堆报告。']:[]),
 ...(meta.arm==='B'?['again {} 可选再采一次默认三堆报告。']:[]),
 ...(meta.arm==='C'?[
 '另有 Memory Lab。请自己选观察对象，提出并实际核验至少两条相互竞争的引用路径。services {q?} 查全量服务编号，按字母排序，无预选。编号区分大小写，取 createDecorator 的字符串。',
 'trace {opened:[服务编号,属性,...],peer?:[...]} 最多一次，按你选择的对象以弱引用跟踪。返回三次关闭后的存活、到根的实际保留路径。未出现不等于不存在。可在 check 前使用。耗时约一分钟。',
 'check {opened:[...],peer?:[...],paths:[[服务编号,字段,...],...]} 最多一次，独立新会话，核对具体路径终点是否与旧实例或同伴严格相同。在报告中记录你的核验结果。可与 trace 选择不同对象，耗时约十秒。',
 'opened 是从服务出发在每次打开操作后取对象的逐级路径，peer 在基线取，默认沿用 opened 路径。同伴应全程为同一对象。观察路径可读属性和 getter、数组下标、@values:0/@keys:0/@set:0、@get:字符串键。每段均写成字符串。不能调用方法。',
 'paths 最多8条，每条用服务编号开头，后接自身数据字段或 @items 数组遍历、@values/@keys 遍历Map、@set 遍历Set、@props 记录值、@get:字符串键、@base 原型。末次GC后检查，不能经 getter。identity-match 只验证实际身份，源码行需另外指出。用同一命令加 skip 分页，不能重试。'
 ]:[])
];
function look(){
  if(op==='open')return list.brief+'\n'+menu.join('\n');
  if(op==='view'){
    assert(list.files.includes(a.file));
    const from=Math.max(1,Number(a.from)||1);
    return text(inside(old,a.file)).split('\n').slice(from-1,from-1+(Number(a.n)||70)).map((l,i)=>(i+from)+' '+l).join('\n');
  }
  const re=new RegExp(a.q??'','i');
  if(op==='files')return list.files.filter(f=>re.test(f)).join('\n');
  assert(op==='find'&&a.q);
  const inc=new RegExp(a.in??'','i'),lines=[];
  for(const f of list.files)if(inc.test(f)){
    const s=text(inside(old,f));
    if(!re.test(s)&&!a.q.includes('^')&&!a.q.includes('$'))continue;
    for(const [i,l] of s.split('\n').entries())if(re.test(l)){
      lines.push(f+':'+(i+1)+' '+l.trim().slice(0,280));
      if(lines.length>=1500)return lines.join('\n');
    }
  }
  return lines.join('\n');
}
async function data(){
  if(op==='mem'&&meta.arm!=='A')return display(join(base,'runs',meta.prefetch,meta.session));
  if(op==='services'&&meta.arm==='C'){
    const re=new RegExp(a.q??'','i');
    return read(join(base,'runs',meta.prefetch,'outcome.json')).catalog.filter(x=>re.test(x)).join('\n');
  }
  if(op==='again'&&meta.arm==='B'||(op==='trace'||op==='check')&&meta.arm==='C'){
    const dir=join(folder,op),f=join(dir,'result.json');
    if(existsSync(f))return read(f);
    mkdirSync(dir);
    save(join(dir,'selection.json'),a);
    let output;
    try{
      const {run}=await import('./run.mjs');
      const {dir:session,r,receipt}=await run({kind:op==='again'?'mem':op,parent:dir,spec:a});
      if(!receipt.ok) output={status:'inconclusive',stage:receipt.stage,
        reason:['unresolved-selection','missing-subject','reused-subject','companion-replaced','Timeout'].find(t=>receipt.reason?.includes(t))??'runtime or evidence unavailable'};
      else if(op==='again')output=display(session);
      else {
        const facts=r.facts.filter(t=>t.role!=='warmup');
        const paths=op==='trace'?facts.filter(t=>t.role==='retired').map(t=>{
          const x=r.heap.paths[t.slot];
          return {phase:t.phase,status:x.status,id:x.id,path:x.path?.map(n=>[n.id,n.name,n.to?.type,n.to?.name])};
        }):undefined;
        output={facts,checks:receipt.checks,paths,peerBehavior:r.peer,reopen:r.reopen,strict:receipt.strict,
          shutdownErrors:receipt.consoleErrors,ms:receipt.elapsedMs};
      }
    }catch(e){save(join(dir,'failure.json'),{message:String(e).slice(0,250)});output={status:'unavailable',reason:'input or runtime failure'};}
    save(f,output);return output;
  }
  return look();
}
let value,valid=true;
try{value=await data();}catch{value='Invalid command, file, regex or argument';valid=false;}
const msg=typeof value==='string'?value:JSON.stringify(value);
const skip=Math.max(0,Number(a.skip)||0);
let body=msg.slice(skip,skip+13000);
while(Buffer.byteLength(body)>Math.min(14000,left)-130)body=body.slice(0,Math.floor(body.length*.95));
if(elapsed()>=budget.seconds*1000)body='Deadline exceeded';
const more=skip+body.length<msg.length?' skip='+String(skip+body.length):'';
const out='['+(rows.length+1)+'/22 '+Math.floor((budget.seconds*1000-elapsed())/1000)+'s '+
  Math.floor((left-Buffer.byteLength(body)-130)/1024)+'KiB left'+more+']\n'+body+'\n';
const bytes=Buffer.byteLength(out);
assert(bytes<=left);
writeFileSync(log,JSON.stringify({op,a,at:now,ms:Date.now()-now,valid,bytes,sha:hash(out)})+'\n',{flag:'a'});
process.stdout.write(out);
