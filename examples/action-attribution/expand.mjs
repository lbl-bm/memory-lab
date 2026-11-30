import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {json,save} from './tools.mjs';
export function expand(proof){
  if(!proof)return [];
  if(proof.status!=='compared')return [{key:'P0',kind:'pair',required:true,ids:[],phases:[],reason:proof.reason,status:'unknown'}];
  const paths=proof.transitions.map((t,i)=>{
    const phases=t.usualStageEdges.map(s=>({checkpoint:s.phase,paths:s.paths.map(p=>({handler:p.handler,receiver:p.receiver,suffix:p.suffix}))}));
    const ids=[...new Set(phases.flatMap(s=>s.paths.map(p=>p.receiver)).filter(n=>n!=null))];
    return {key:'T'+i,kind:'path',scope:t.scope,event:t.event,nominal:t.usualReceiver,ids,source:t.site,readyCallback:t.usualHandler,
      referenceCounts:t.referenceCounts,phases,required:t.actionEvidence?.requiresReview??true,reason:t.actionEvidence?.reason??t.reason,
      status:t.actionEvidence?.outcome??t.status};
  });
  const receivers=proof.decisions.map((d,i)=>{
    const linked=paths.filter(t=>t.nominal===d.usualReceiver&&t.scope===proof.operation.scope);
    return {key:'D'+i,kind:'receiver',nominal:d.usualReceiver,ids:[...new Set([d.usualReceiver,...linked.flatMap(x=>x.ids)])],
      links:linked.map(t=>t.key),phases:[],required:d.actionEvidence?.requiresReview??true,reason:d.actionEvidence?.reason??d.reason,status:d.actionEvidence?.outcome??d.status};
  });
  return [...paths,...receivers];
}
function totals(lines,positive){
  const q={raw:lines.length,manual:0,rawPossibleOtherPaths:0,rawPossibleOtherReceivers:0,manualPossibleOtherPaths:0,manualPossibleOtherReceivers:0,
    rawCheckpointPathRows:0,manualCheckpointPathRows:0,rawOtherCheckpointPathRows:0,manualOtherCheckpointPathRows:0};
  for(const row of lines){q.manual+=+row.required;
    if(row.kind!=='pair'&&(!row.ids.length||row.ids.some(id=>!positive.has(id)))){
      const k=row.kind==='path'?'Paths':'Receivers';q['rawPossibleOther'+k]++;q['manualPossibleOther'+k]+=+row.required;
    }
    for(const p of row.phases.flatMap(s=>s.paths)){
      q.rawCheckpointPathRows++;q.manualCheckpointPathRows+=+row.required;
      if(!positive.has(p.receiver)){q.rawOtherCheckpointPathRows++;q.manualOtherCheckpointPathRows+=+row.required;}
    }
  }return q;
}
function markdown(lines){
  if(!lines.length)return '(no expanded comparison)\n';
  const cols=['| Row | Review | Decision and basis | Possible ordinary receivers | All scoped observations |','| --- | --- | --- | --- | --- |'];
  const clean=v=>String(v??'unknown').replace(/[|\r\n]/g,' ');
  for(const r of lines){
    const suffix=p=>p.suffix?.map(e=>'#'+e.sourceId+' '+e.type+'.'+e.nameOrIndex+' → #'+e.targetId).join(', ')??'unmapped receiver';
    const phases=r.phases.map(s=>s.checkpoint.join('-')+' ['+s.paths.map(p=>'callback #'+p.handler+' '+suffix(p)).join(' / ')+']').join('; ');
    const description=r.kind==='path'?r.scope+' '+r.event+' · ready #'+r.readyCallback+' · ref counts '+r.referenceCounts.join('/')+' · '+phases:r.links?.join(', ')??'pair evidence';
    cols.push('| '+[r.key,r.required?'required':'audited',r.status+' / '+(r.reason??''),r.ids.join(', ')||'unmapped',description].map(clean).join(' | ')+' |');
  }return cols.join('\n')+'\n';
}
export async function compareExpanded(input,dest){
  await mkdir(dest);const rows=[],doc=['# R13 / R14 同一展开入口','','每条原始转移、每个接收者判定，以及各个观测阶段的全部候选槽均在下表。同一条不明确的转移可包含两个不同接收者。所有 unknown 保留人工复核。',''];
  for(const rep of ['a','b'])for(const set of ['original','new']){
    const base=join(input,set+'-'+rep),scored=await json(join(base,'results.json'));
    for(const row of scored.rows){
      const item={rep,set,id:row.id,methods:{}},ids=new Set(row.oracle.ids.filter((_,i)=>row.positive[i]));rows.push(item);
      for(const m of ['r13','r14']){
        const f=join(base,row.id,m),sub=(await readdir(f)).find(n=>n.startsWith('candidates-'));
        const data=await json(join(f,sub,'candidates.json')),lines=expand(data.pairedWorkflow);
        item.methods[m]=totals(lines,ids);
        doc.push('## '+rep.toUpperCase()+' / '+row.id+' / '+m.toUpperCase(),'',
          markdown(lines),'');
      }
    }
  }
  await save(join(dest,'results.json'),rows);await writeFile(join(dest,'expanded.md'),doc.join('\n'),{flag:'wx'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='batch')await compareExpanded(resolve(process.argv[3]),resolve(process.argv[4]));
  else console.log(markdown(expand((await json(resolve(process.argv[2]))).pairedWorkflow)));
}
