import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const [frozen,fresh,destination]=process.argv.slice(2).map(x=>resolve(x));
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const all=[...(await read(join(frozen,'results.json'))).sets,...(await read(join(fresh,'results.json'))).sets];
const sum=(xs,f)=>xs.reduce((a,r)=>a+(f(r)??0),0);
const fmt=n=>n==null?'—':n.toFixed(3), pair=(a,b)=>a+'/'+b;
function totals(rows,unit) {
  const ok=rows.filter(r=>r.run==='produced'),pos=ok.filter(r=>r.positive),neg=ok.filter(r=>!r.positive),causes=sum(pos,r=>r.labels.length);
  return {requested:rows.length,produced:ok.length,failed:rows.filter(r=>r.run!=='produced').map(r=>[r.id,r.run,r.error]),
    cases:pos.length,causes,negatives:neg.length,firstAt3:sum(pos,r=>Number(r[unit].at3.any>0)),firstAt10:sum(pos,r=>Number(r[unit].at10.any>0)),
    firstMrr:pos.length?sum(pos,r=>r[unit].reciprocal)/pos.length:null,
    distinctAt3:sum(pos,r=>r[unit].at3.distinct),distinctAt10:sum(pos,r=>r[unit].at10.distinct),
    causeMrr:causes?sum(pos,r=>r[unit].distinctReciprocalSum)/causes:null,expandedHitsAt3:sum(pos,r=>r[unit].at3.any),
    representativesAt3:sum(pos,r=>r[unit].at3.representatives),childrenOnlyAt3:sum(pos,r=>r[unit].at3.childrenOnly),
    review3:sum(neg,r=>r[unit].review3),review10:sum(neg,r=>r[unit].review10),expand3:sum(neg,r=>r[unit].expanded3),expand10:sum(neg,r=>r[unit].expanded10),
    inspected:sum(ok,r=>r.scope.inspectedInstanceCount),unknownRows:sum(ok,r=>r.unknownRows),omittedGroups:sum(ok,r=>r.scope.omittedGroupCount),
    omittedInGroups:sum(ok,r=>r.scope.omittedInstanceCountInSelectedGroups),budget:64*ok.length,anomalyUnknown:ok.filter(r=>r.anomaly==='unknown').length,
    abnormalNegatives:neg.filter(r=>r.anomaly==='abnormal').length};
}
// Evaluation-only fan-out measurement on the J01 literal path already reported
// by the unmodified CLI. The label and these names never enter either ranker.
async function libraryFanout(report,path) {
  const edges=path?.edges??[], array=edges.find(e=>e.type==='element' && e.source.name==='Array')?.source.id;
  if(array===undefined)return null;
  const series=await read(report.input.seriesPath),point=report.input.points.findLast(p=>p.phase==='back');
  const roots=series.listenerInventory.checkpoints.findLast(p=>p.phase==='back').after;
  const heap=await read(point.path),m=heap.snapshot.meta,n=m.node_fields,e=m.edge_fields;
  const nt=n.indexOf('type'),ni=n.indexOf('id'),nc=n.indexOf('edge_count'),et=e.indexOf('type'),en=e.indexOf('name_or_index'),to=e.indexOf('to_node');
  const starts=new Map();for(let i=0,j=0;i<heap.nodes.length;i+=n.length){starts.set(heap.nodes[i+ni],[j,heap.nodes[i+nc]]);j+=heap.nodes[i+nc]*e.length;}
  const slots=(id,kind,name)=>{
    const [j,count]=starts.get(id)??[0,0],out=[];
    for(let i=j;i<j+count*e.length;i+=e.length){const t=heap.edges[i+to];if(m.edge_types[et][heap.edges[i+et]]===kind&&(name===undefined||heap.strings[heap.edges[i+en]]===name))
      out.push({type:m.node_types[nt][heap.nodes[t+nt]],id:heap.nodes[t+ni]});}return out;
  };
  const records=slots(array,'element').filter(r=>r.type==='object');
  const handlers=new Set(records.flatMap(r=>slots(r.id,'property','handler').filter(h=>h.type==='closure').map(h=>h.id)));
  const native=new Set(roots.flatMap(r=>r.entries.filter(e=>e.type==='review-cycle').map(e=>e.handlerId)));
  return {checkpoint:{phase:point.phase,cycle:point.cycle},libraryRecords:records.length,distinctLibraryHandlers:handlers.size,distinctNativeRegistrations:native.size,
    applicationHandlersAlsoNative:[...handlers].filter(h=>native.has(h)).length};
}
const summary=[];
for(const set of all){
  const groups={all:set.rows};
  if(set.name.startsWith('review-'))groups.holdout=set.rows.filter(r=>r.split==='holdout');
  const aggreg=Object.fromEntries(Object.entries(groups).map(([k,rows])=>[k,{object:totals(rows,'object'),group:totals(rows,'group')}]));
  let libraryPath=null;
  if(set.name.startsWith('review-')){
    const dir=join(fresh,set.name,'J01'),folders=(await readdir(dir)).filter(n=>n.startsWith('candidates-'));
    if(folders.length===1){const report=await read(join(dir,folders[0],'candidates.json')),label=set.rows.find(r=>r.id==='J01').labels[0];
      const instance=report.groups.flatMap(g=>g.instances).find(i=>i.nodeId===label),path=instance?.path?.path??instance?.path?.witnessPath;
      libraryPath={checkpoint:instance?.path?.checkpoint,outcome:instance?.path?.outcome,fanout:await libraryFanout(report,path),edges:path?.edges.map(x=>({from:x.source.name,type:x.type,label:x.nameOrIndex,to:x.target.name}))};
    }
  }
  summary.push({...set,metrics:aggreg,libraryPath,objectMs:sum(set.rows,r=>r.objectMs),groupMs:sum(set.rows,r=>r.groupMs)});
}
const gates=summary.filter(s=>['browser-witness','browser-repeat'].includes(s.name)).map(s=>{
  const {object:a,group:b}=s.metrics.all;
  return {set:s.name,oldTop3:a.review3,newTop3:b.review3,oldTop10:a.review10,newTop10:b.review10,
    met:b.review3<a.review3&&b.review10<a.review10&&b.distinctAt3>=a.distinctAt3&&b.distinctAt10>=a.distinctAt10&&a.produced===a.requested};
});
assert.equal(gates.length,2);
const decision=gates.every(g=>g.met)?'review-further-controls':'retain-R4';
const rows=['# R5 对象、审查组与展开成本','','生产结论 **'+decision+'**。同一采集两种视图共享 R4 的对象排序。每个组最多分配给一个独立标注的业务生命周期，同组内的多个标注对象单列为展开命中。每份复采独立计分。','',
'| 输入／划分 | 正例案／标注原因／负例 | 首目标 Hit@3／10、MRR | 独立原因 Hit@3／10、MRR | 负例对象前三／前十 | 负例组前三／前十 | 前三／前十组展开对象 |',
'|---|---:|---|---|---|---|---|'];
for(const set of summary)for(const [cut,m] of Object.entries(set.metrics)){
  const a=m.object,b=m.group,first=x=>pair(x.firstAt3,x.firstAt10)+'，'+fmt(x.firstMrr),label=x=>pair(x.distinctAt3,x.distinctAt10)+'，'+fmt(x.causeMrr);
  rows.push('| '+[set.name+' / '+cut,[a.cases,a.causes,a.negatives].join('/'),first(a)+' → '+first(b),label(a)+' → '+label(b),pair(a.review3,a.review10),pair(b.review3,b.review10),pair(b.expand3,b.expand10)].join(' | ')+' |');
}
for(const set of summary){
  const m=set.metrics.all.object;
  rows.push('','## '+set.name,'','清单 `'+set.manifestSha256+'`。实际输出 '+pair(m.produced,m.requested)+'。R4 候选 CLI 共 '+set.objectMs+' ms，附加分组共 '+set.groupMs+' ms。实际抽样 '+pair(m.inspected,m.budget)+'，其中 '+m.unknownRows+' 个对象未能定序。遗漏 '+m.omittedGroups+' 个组，入选组内遗漏 '+m.omittedInGroups+' 个对象。异常 unknown '+pair(m.anomalyUnknown,m.produced)+'。','',
  '| 案例 | 划分 | 正例目标名次 对象 → 组 | 前三可独立分配原因 对象 → 组 | 负例审查 对象 → 组 → 展开（前三／前十） | 折叠子项 | 目标状态 |',
  '|---|---|---|---|---|---:|---|');
  for(const r of set.rows){
    if(r.run!=='produced'){rows.push('| '+r.id+' | '+r.split+' | '+r.run+' | — | — | — | '+(r.error??'')+' |');continue;}
    const ranks=v=>v.ranks.map(x=>x??'未中').join('、'),a=r.object,b=r.group;
    const burden=r.positive?'—':[pair(a.review3,a.review10),pair(b.review3,b.review10),pair(b.expanded3,b.expanded10)].join(' → ');
    rows.push('| '+[r.id,r.split,r.positive?ranks(a)+' → '+ranks(b):'—',r.positive?pair(a.at3.distinct,r.labels.length)+' → '+pair(b.at3.distinct,r.labels.length):'—',burden,r.folded,r.labelStatus.map((x,i)=>r.labelReason[i]??x).join('、')].join(' | ')+' |');
  }
}
await mkdir(destination);
await writeFile(join(destination,'results.json'),JSON.stringify({decision,gates,sets:summary},null,2)+'\n',{flag:'wx'});
await writeFile(join(destination,'comparison.md'),rows.join('\n').trimEnd()+'\n',{flag:'wx'});
