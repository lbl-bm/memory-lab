import assert from 'node:assert/strict';
import {join} from 'node:path';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {hash} from '../../src/config.mjs';
import {read,save,inside,digest} from '../../toolbox/lib.mjs';
import {text} from '../agent-blind/study.mjs';
import {display} from '../agent-blind/materials.mjs';
import {question,ticket,budget,operation,ownership,joint,ablation,refutation} from './lib.mjs';
import {declaration,toolsFor,charge} from '../ablation/record.mjs';

const now=Date.now(),[id,op]=process.argv.slice(2);
const stop=s=>{console.log(s);process.exit();};
const folder=ticket(id),meta=read(join(folder,'meta.json'));
const base=question(meta.q),old=join(base,'public/app');
const list=read(join(base,'sources.json'));
const log=join(folder,'reads.jsonl'),sealed=join(folder,'answer.json');
const rows=existsSync(log)?text(log).trim().split('\n').map(s=>JSON.parse(s)):[];
const initial=join(folder,'initial.json'),locked=ablation&&existsSync(initial);
const enabled=!ablation||locked||op==='lock';
const prepaid=enabled?charge(meta,rows,refutation,op):0;
const elapsed=()=>Date.now()-(rows[0]?.at??now)+prepaid;
const left=budget.bytes-rows.reduce((sum,r)=>sum+r.bytes,0);
if(existsSync(sealed))stop('Already sealed');
if(!rows.length&&op!=='open')stop('Open first');
const raw=op==='open'?'{}':readFileSync(0,'utf8').trim()||'{}';
let a;
try{a=JSON.parse(raw);}catch{stop('JSON required');}
if(ablation){
  if(!['open','find','view','files','lock','submit'].includes(op)&&(!locked||!toolsFor(meta.arm,refutation).includes(op)))stop('Unavailable command');
  if(op==='lock'&&locked)stop('Already locked');
  if(op==='submit'&&!locked)stop('Lock first');
  if(['trace','check'].includes(op)&&rows.some(r=>r.op===op)&&!(Number(a.skip)>0))stop('Already captured');
  if(op==='lock'||op==='submit'){
    const bytes=Buffer.byteLength(raw)+(locked?read(initial).bytes:0);
    if(!declaration(a)||bytes>budget.submission)stop('Expected decision, plan, top[], edits[], combined <=12KiB');
  }
}
if(op==='submit'){
  if(!Array.isArray(a.top)||a.top.length>3||!Array.isArray(a.edits)||Buffer.byteLength(raw)>budget.submission)
    stop('Expected top[] up to 3, edits[], total <=12KiB');
  const at=Date.now(),ms=at-rows[0].at+prepaid,within=ms<=budget.seconds*1000;
  save(sealed,{at,ms,within,initial:locked?digest(initial):undefined,log:digest(log),bytes:Buffer.byteLength(raw),answer:a});
  stop(id+' sealed '+ms+'ms');
}
if(rows.length>=budget.reads||elapsed()>=budget.seconds*1000||left<150)stop('No reads left, submit now.');
const menu=[
 'files {q?} 旧版路径，view {file,from?,n?} 起始行从1计，find {q,in?} 查代码，q/in 是忽略大小写的 JS 正则。大项目建议 in 限定相对路径。skip 是所有返回的分页字符偏移。',
 ...(meta.arm!=='A'?['mem {} 读取未标注的 Meta MemLab 默认三堆报告。']:[]),
 ...(!ablation&&meta.arm==='B'?['again {} 可选再采一次默认三堆报告。']:[]),
 ...((meta.arm==='C'||ablation&&['D','E'].includes(meta.arm))?[
 '另有 Memory Lab。请自己选观察对象，提出并实际核验至少两条相互竞争的引用路径。services {q?} 查全量服务编号，按字母排序，无预选。编号区分大小写，取应用 lab.services() 的键。',
 'trace {opened:[服务编号,属性,...],peer?:[...]} 最多一次，按你选择的对象以弱引用跟踪。返回三次关闭后的存活、到根的实际保留路径。未出现不等于不存在。可在 check 前使用。耗时约一分钟。',
 'check {opened:[...],peer?:[...],paths:[[服务编号,字段,...],...]} 最多一次，独立新会话，核对具体路径终点是否与旧实例或同伴严格相同。在报告中记录你的核验结果。可与 trace 选择不同对象，耗时约十秒。',
 ...(joint?['trace 和 check 可同时选两个对象。用 also:{opened:[...],peer:[...],...} 写第二套独立选择，两套平分选择预算。两者共用 8 条 paths。可加 link:[字段,...] 验证主对象沿自有数据字段能否到达第二个对象。links.round=-1 是同伴。单条路径不支持或某个选择失败时，其他结果仍有效。']:[]),
 ...(operation?[
 ...(ownership?[
 '先根据源码判断哪个实例的生命周期应结束、谁应解除哪条边。trace 的 opened 和 peer 请直接指向该实例及其同类同伴。能辨认它的附属数据、当前内容、绑定方法等可以换掉或被复用，观察这些对象不能代替观察实例本身。',
 '若身份特征在下层，另给 witness:["相对字段",...] 和 where:{字段:值}，只用子对象字段筛选。peerWitness 默认沿用 witness，搭配 peerWhere。返回的目标仍是 opened/peer 的终点，关闭时无视筛选条件，核对整个活动范围。用遍历覆盖所有位置，单个槽位变化不足以证明退出。'
 ]:[]),
 '自主证明对象属于当轮操作。trace/check 请给 opened 和 peer 两条路径，从服务名逐段读取自有数据属性（含双下划线字段），不能用 getter 或调用方法。选择可从界面和源码交叉验证、有稳定区别于其他对象的业务特征，并排除同伴。不要依赖集合固定下标。追踪和核对各一次，可先 check 验证选择。',
 'opened/peer 可用 @items 遍历数组、@set 遍历 Set、@values/@keys 遍历 Map、@get:字符串键 取 Map 项、@lookup:字段 用当前对象的字段值返回最近 Map 查找下一对象，可连续使用。另可给顶层 where:{字段:原始值}、peerWhere:{...} 严格匹配各自对象自有字段。可给 keysIn:[服务,字段,...] 或 peerKeysIn:[...] 将遍历限制在另一张活动 Map 也存在的键上。',
 '工具对比操作前后对象身份，只收当轮唯一新进入所选范围、未跨代重复的对象。peer 需稳定且唯一。operation 中 round=0 暖机，1..3 正式轮。exit=left-scope 表示关闭后已退出所选范围，still-in-scope 仅表明仍在此范围内。请用当前活动关系确定退出，留存路径另查。范围变化不证明新分配或回收。'
 ]:['opened 是从服务出发在每次打开操作后取对象的逐级路径，peer 在基线取，默认沿用 opened 路径。同伴应全程为同一对象。观察路径可读属性和 getter、数组下标、@values:0/@keys:0/@set:0、@get:字符串键。每段均写成字符串。不能调用方法。']),
 'paths 最多8条，每条用服务编号开头，后接自身数据字段或 @items 数组遍历、@values/@keys 遍历Map、@set 遍历Set、@props 记录值、@get:字符串键、@base 原型。末次GC后检查，不能经 getter。identity-match 只验证实际身份，源码行需另外指出。用同一命令加 skip 分页，不能重试。'
 ]:[])
];
function look(){
  if(ablation&&op==='lock'){
    const ms=now-rows[0].at;
    save(initial,{at:now,ms,within:ms<=budget.seconds*1000,bytes:Buffer.byteLength(raw),answer:a,log:digest(log)});
    const tools=toolsFor(meta.arm,refutation);
    if(refutation&&meta.arm==='C'){
      const price=(meta.prepay/1000).toFixed(1);
      return '初稿已封存，终稿余 '+(budget.submission-Buffer.byteLength(raw))+' 字节。先想哪种观测会改变决策。按需选最小核验，可只做一项，证据充足也可不采并说明。'+
        'mem 或 services 首次调用共计 '+price+' 秒。知道服务名可直接 check 或 trace，不必先拿报告。可访问的具体持有者用 check，隐藏或未知路径用 trace。每项限一次，跨会话对象编号不可拼接。\n'+
        menu.slice(1).join('\n').replace('请自己选观察对象，提出并实际核验至少两条相互竞争的引用路径。','请自主选对象和对照路径。').replace('耗时约一分钟','过往采集约 11 秒');
    }
    const guide=menu.slice(1).filter(line=>!line.startsWith('check ')||tools.includes('check'))
      .filter(line=>!line.startsWith('trace ')||tools.includes('trace'))
      .filter(line=>!line.startsWith('paths ')||tools.includes('check'));
    return '初稿已封存，终稿余 '+(budget.submission-Buffer.byteLength(raw))+' 字节。先独立复核，再交卷。'+
      (tools.length?'本轮仅开放以下动态命令，请使用 '+tools.join('、')+'。未列出的命令不可用。paths 仅写在顶层。\n'+guide.join('\n'):'本轮只读源码，独立检查竞争解释和修复范围。');
  }
  if(ablation&&op==='open')return list.brief+'\n'+menu[0]+'\n只允许修复 files 中的库源码。demo.* 为宿主，禁止修改。请先 lock 初稿。';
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
  if(op==='services'&&(meta.arm==='C'||ablation)){
    const re=new RegExp(a.q??'','i');
    return read(join(base,'runs',meta.prefetch,'outcome.json')).catalog.filter(x=>re.test(x)).join('\n');
  }
  if(op==='again'&&meta.arm==='B'||(op==='trace'||op==='check')&&(meta.arm==='C'||ablation)){
    const dir=join(folder,op),f=join(dir,'result.json');
    if(existsSync(f))return read(f);
    mkdirSync(dir);
    save(join(dir,'selection.json'),a);
    let output;
    try{
      const {run}=await import('./run.mjs');
      const {dir:session,r,receipt}=await run({q:meta.q,kind:op==='again'?'mem':op,parent:dir,spec:a});
      if(!receipt.ok) output={status:'inconclusive',stage:receipt.stage,
        reason:['unresolved-selection','missing-subject','reused-subject','companion-replaced','Timeout','ambiguous-subject','preexisting-subject','ambiguous-peer','selector-accessor','invalid-selector','unresolved-index','selection-limit','invalid-filter','invalid-witness','missing-lookup-map'].find(t=>receipt.reason?.includes(t))??'runtime or evidence unavailable'};
      else if(op==='again')output=display(session);
      else {
        const facts=r.facts.filter(t=>t.role!=='warmup');
        const paths=op==='trace'?facts.filter(t=>t.role==='retired').map(t=>{
          const x=r.heap.paths[t.slot];
          return {phase:t.phase,status:x.status,id:x.id,path:x.path?.map(n=>[n.id,n.name,n.to?.type,n.to?.name])};
        }):undefined;
        output={facts,operation:receipt.operation,checks:receipt.checks,paths,peerBehavior:r.peer,reopen:r.reopen,strict:receipt.strict,
          also:receipt.also,links:receipt.links,reason:receipt.reason,shutdownErrors:receipt.consoleErrors,ms:receipt.elapsedMs};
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
