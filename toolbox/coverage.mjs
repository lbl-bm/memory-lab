import {readFileSync} from 'node:fs';
import {hash} from '../src/config.mjs';
import {inside} from './lib.mjs';
import {exits,generations} from './retention.mjs';
import {summarize,usable} from './mechanism.mjs';
import {includeCandidates} from './repair-hints.mjs';

const same=(a,b)=>a&&b&&a.from===b.from&&a.to===b.to&&a.type===b.type&&a.name===b.name&&
  (a.index===undefined||b.index===undefined||a.index===b.index);

// An inline callback's enclosing call is a source clue, never a recorded
// registration. Only consult the matching local source, never the patch.
function hints(base){
  const cache=new Map();
  return (row,definition)=>{
    if(!base||!definition)return;
    const {file,line}=definition;
    const site=row.path?.find(n=>n.definition?.file===file&&n.definition.line===line)?.definition;
    if(!site?.sha256)return;
    if(!cache.has(file)){
      try{
        const bytes=readFileSync(inside(base,file));
        cache.set(file,{sha:hash(bytes),lines:bytes.toString().split(/\r?\n/)});
      }catch{cache.set(file,{});}
    }
    const source=cache.get(file);
    if(source.sha!==site.sha256)return;
    const text=source.lines[line-1]?.slice(Math.max(0,definition.column-180),definition.column+24);
    const call=text?.match(/([\w$]+(?:\.[\w$]+)*)\s*\(\s*(?:async\s+)?(?:function\b|\([^()]*\)\s*=>)/);
    if(call)return {file,line,callee:call[1]};
  };
}

function groups(entries,hint){
  const owners=new Map();
  for(const {item,row} of entries){
    const id=item.holder.id;
    if(!owners.has(id))owners.set(id,new Set());
    owners.get(id).add(row.cycle);
  }
  const buckets=new Map();
  for(const {item,row,kind} of entries){
    const {holder,history,edge,...detail}=item;
    const shared=owners.get(holder.id).size>1;
    const owner={...holder,id:shared?holder.id:undefined,lifetime:shared?'across-cycles':'observed'};
    const motif=history&&{period:history.period,links:history.links,callbacks:history.callbacks};
    const key=JSON.stringify([kind,row.kind,owner,detail,motif,row.link]);
    if(!buckets.has(key))buckets.set(key,[]);
    const lanes=buckets.get(key);
    // Even identical-looking handlers may coexist in the same generation.
    let group=lanes.find(g=>!g.cycles.includes(row.cycle)||same(g.example,edge));
    if(!group){
      group={kind,subject:row.kind,link:row.link,holder:owner,...detail,example:edge,
        callHint:hint(row,detail.definition),cycles:[],history:motif&&{...motif,depths:[],counts:[]}};
      lanes.push(group);
    }
    if(group.cycles.includes(row.cycle))continue;
    group.cycles.push(row.cycle);
    if(history){
      group.history.depths.push(history.depth);
      group.history.counts.push(history.counts);
    }
  }
  return [...buckets.values()].flat();
}

function growing(g){
  const counts=g.history?.depths;
  return counts?.length>=2&&counts.every((n,i)=>!i||n<counts[i-1]);
}

// Replay accepts only evidence from a single verified session. Default cuts
// model the first observed subscription, not an edit inferred from text.
export function coverage(report,{sourceRoot,identity,after}={}){
  const rows=exits(report).sort((a,b)=>a.cycle-b.cycle);
  const active=rows.filter(r=>r.alive&&r.expectation!=='retain');
  const primary=active.filter(r=>r.expectation==='release');
  const cuts=[],entries=[],gaps=new Set();
  let excludedUnknown=0;
  let found=false;
  const uncertain=identity&&(identity.target!=='match'||!identity.exit);
  for(const row of primary){
    const item=summarize(row,report.probe?.sites);
    if(!item){gaps.add('no-path');continue;}
    const {search}=row;
    cuts.push(item.edge);
    entries.push({item,row,kind:'reference'});
    if(!search||!same(item.edge,search.cut)){
      gaps.add(search?.reason??'no-saved-search');
      continue;
    }
    if(search.reason)gaps.add(search.reason);
    excludedUnknown+=search.unsupported??0;
    if(search.status==='unknown')gaps.add('incomplete');
    if(search.status==='found'&&search.alternatives?.length){
      for(const branch of search.alternatives){
        if(same(item.edge,branch.edge))continue;
        entries.push({item:branch,row,kind:'alternative'});
        found=true;
      }
    }
  }
  for(const row of active.filter(r=>r.expectation==='candidate')){
    if(!usable(row.path))continue;
    const item=summarize(row,report.probe?.sites);
    if(!item)continue;
    const intersects=cuts.some(e=>row.path.some(n=>n.id===e.from&&n.to?.id===e.to&&
      n.to.type===e.type&&n.to.name===e.name&&(e.index===undefined||n.to.index===e.index)));
    if(!intersects)entries.push({item,row,kind:'lead'});
    if(cuts.some(e=>same(e,row.search?.cut))){
      for(const branch of row.search.alternatives??[]){
        if(!cuts.some(e=>same(e,branch.edge)))entries.push({item:branch,row,kind:'lead'});
      }
    }
  }
  const mechanisms=groups(entries,hints(sourceRoot));
  const signals=[];
  if(found)signals.push('alternative-path');
  const area=g=>g.kind==='lead'&&g.subject==='dom'&&
    (g.link||g.cycles.length>=2&&(g.definition||g.capture||g.registration||g.area.length>1));
  if(mechanisms.some(area))signals.push('area-residue');
  if(mechanisms.some(growing))signals.push('growing-history');
  if(primary.length)signals.push('live-after-exit');
  if(uncertain)gaps.add('identity-unconfirmed');
  if(!rows.some(r=>r.expectation==='release'))gaps.add('no-release-contract');
  if(report.dom.some(d=>d.limited))gaps.add('limited-dom');
  const explained=mechanisms.filter(g=>g.kind==='reference');
  const unexplained=mechanisms.filter(g=>g.kind!=='reference').sort((a,b)=>
    Number(b.kind==='alternative')-Number(a.kind==='alternative')||
    Number(!!area(b))-Number(!!area(a))||b.cycles.length-a.cycles.length);
  const status=found?'found':[...gaps].some(g=>g!=='limited-dom')?'unknown':'none';
  return includeCandidates({title:'修复覆盖检查',generations:generations(rows),status,excludedUnknown,
    conclusion:status==='found'?'发现未覆盖路径':status==='unknown'?'未知':'暂未发现未覆盖路径',
    scope:'已解释项仅表示假设清理主路径的具体边。仅搜索可信边。候选只作线索，图搜索不能证明补丁生效或 GC 释放。',
    explained:explained.slice(0,3),unexplained:unexplained.slice(0,4),
    omitted:Math.max(0,explained.length-3)+Math.max(0,unexplained.length-4),gaps:[...gaps],signals},report,after);
}
