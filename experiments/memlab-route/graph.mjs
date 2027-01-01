// Separate from the default detector. This worker is given the identity table.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { searchBranches } from '../../toolbox/edge-search.mjs';
import { mechanism } from '../../toolbox/mechanism.mjs';
import { nativePrefix } from '../../toolbox/native-prefix.mjs';
import { route,joins } from './route.mjs';
const req = createRequire(createRequire(import.meta.url).resolve('memlab/package.json'));
const read = path=>JSON.parse(readFileSync(path));
export function displayed(groups) {
  assert.ok(Array.isArray(groups));
  return groups.map(group=>{
    const rows=Object.keys(group).filter(k=>/^\d+:/.test(k));
    assert.ok(rows.length);
    return rows.map((entry,i)=>{
      const parts=/^(\d+):.*?@(\d+) \$retained-size:/.exec(entry);
      assert.ok(parts && Number(parts[1])===i,'unexpected MemLab display format');
      return {id:Number(parts[2]),leaked:entry.includes('$memLabTag:leaked'),
        text:entry.slice(0,entry.lastIndexOf(' $retained-size:')).slice(0,240)};
    });
  });
}

export function identify(table) {
  assert.equal(table.name,'Array');
  const refs=table.references.filter(e=>e.type==='element').sort((a,b)=>a.name_or_index-b.name_or_index);
  assert.ok(refs.length && refs.length<=64);
  const slots=refs.map((e,index)=>{
    const ref=e.toNode;
    assert.equal(Number(e.name_or_index),index);
    assert.equal(ref.name,'WeakRef');
    const targets=ref.references.filter(t=>t.type==='weak' && t.name_or_index==='target');
    assert.ok(targets.length<=1);
    return {slot:index,refId:ref.id,id:targets[0]?.toNode.id??null};
  });
  const live=slots.filter(s=>s.id!==null);
  assert.equal(new Set(slots.map(s=>s.refId)).size,slots.length);
  assert.equal(new Set(live.map(s=>s.id)).size,live.length);
  return slots;
}

// V8 locations use offsets in the flat nodes array, not node ordinals.
// Do not use this as a record of execution.
export function locations(raw,selected) {
  const {node_fields:n,location_fields:l}=raw.snapshot.meta;
  const found=new Map();
  if (!l || !raw.locations) return found;
  const [oi,script,line,column]=['object_index','script_id','line','column'].map(k=>l.indexOf(k));
  assert.ok(Math.min(oi,script,line,column,n.indexOf('id'))>=0 && raw.locations.length%l.length===0);
  for (let i=0;i<raw.locations.length;i+=l.length) {
    const offset=raw.locations[i+oi];
    assert.ok(offset%n.length===0 && offset<raw.nodes.length);
    const id=raw.nodes[offset+n.indexOf('id')];
    if (selected.has(id)) found.set(id,{scriptId:String(raw.locations[i+script]),
      line:raw.locations[i+line]+1,column:raw.locations[i+column]+1});
  }
  return found;
}

export function query(heap, finder, tableId, nativeIds={}, meta={}) {
  const slots=identify(heap.getNodeById(tableId));
  const nodes=new Map();
  const note=node=>{
    if (!nodes.has(node.id)) nodes.set(node.id,{id:node.id,type:node.type,
      name:node.type.includes('string')?'[string]':node.name.slice(0,128)});
    return node.id;
  };
  const edge=(e,other)=>({type:e.type,name:String(e.name_or_index).slice(0,160),id:note(other)});
  for (const [key,id] of Object.entries(nativeIds)) if (id) {
    const n=heap.getNodeById(id);
    assert.ok(n?.id===id,'unmatched resource '+key);
    note(n);
  }
  let nativeRoots;
  for (const row of slots) {
    if (!row.id) continue;
    const target=heap.getNodeById(row.id);
    const incoming=target.referrers;
    row.incoming=incoming.slice(0,64).map(e=>edge(e,e.fromNode));
    row.extraIncoming=Math.max(0,incoming.length-64);
    let cur=finder.getPathToGCRoots(heap,target);
    const path=[];
    while (cur && path.length<100) {
      const {node,next,edge:e}=cur;
      const item={id:note(node)};
      if (next) {
        assert.equal(e.fromNode.id,node.id);
        assert.equal(e.toNode.id,next.node.id);
        item.to=edge(e,next.node);
        if(meta.searchSlots)item.to.index=e.edgeIndex;
      }
      if (node.type==='closure') {
        const refs=node.references.filter(x=>x.toNode.type==='closure');
        item.callees=refs.slice(0,64).map(x=>edge(x,x.toNode));
        item.extraCallees=Math.max(0,refs.length-64);
      }
      path.push(item);
      cur=next;
    }
    row.path=path;
    row.complete=!cur && path.length>1 && path.at(-1).id===row.id;
    row.weak=path.some(p=>p.to?.type==='weak');
    row.conditional=path.some(p=>/part of key|weakmap|ephemeron/i.test(p.to?.name??''));
    const listeners=meta.finalListeners?.rows;
    if(row.complete&&(row.weak||row.conditional)&&listeners?.length){
      nativeRoots??=new Set(finder.getRootNodeList(heap)[0].map(n=>n.id));
      const replacement=nativePrefix(row,heap,nativeRoots,listeners,(e,to)=>{note(e.fromNode);return edge(e,to);});
      if(replacement)Object.assign(row,replacement);
    }
  }
  let searchMs;
  const candidates=meta.searchSlots?.map(i=>slots[i]).filter(route)??[];
  if(candidates.length){
    const start=performance.now();
    const [boundaries]=finder.getRootNodeList(heap);
    const roots=new Set(boundaries.map(n=>n.id));
    // Treat the page's global object as a boundary. Never walk shortcuts.
    for(const n of boundaries)if(n.type==='native'&&n.name.startsWith('Window')){
      for(const e of n.references)if(e.type==='shortcut'&&e.name_or_index==='global_object')roots.add(e.toNode.id);
    }
    for(const row of candidates){
      const path=row.path.map(p=>({...nodes.get(p.id),to:p.to}));
      row.search=searchBranches(heap,roots,path,(branch,at)=>{
        const item=mechanism(branch,at);
        for(const id of [item.callback,...item.history?.callbacks??[]])if(id)note(heap.getNodeById(id));
        const registrations=joins({path:branch,id:row.id,complete:true},meta);
        return {...item,registrations};
      });
    }
    searchMs=performance.now()-start;
  }
  for (const [id,where] of locations(heap.snapshot,nodes)) nodes.get(id).definition=where;
  return {slots,nodes:Object.fromEntries(nodes),searchMs};
}

if (process.argv[1]===import.meta.filename) {
  const [final,dir]=process.argv.slice(2);
  const meta=read(join(dir,'capture.json'));
  assert.equal(req('memlab/package.json').version,'2.0.6');
  if (!process.stdout.columns) Object.defineProperty(process.stdout,'columns',{value:120});
  const {getFullHeapFromFile}=req('memlab');
  const {TraceFinder,config}=req('@memlab/core');
  config.chaseWeakMapEdge=false;
  const heap=await getFullHeapFromFile(final);
  const finder=new TraceFinder();
  finder.annotateShortestPaths(heap);
  const result=query(heap,finder,meta.table,meta.nativeIds,meta);
  writeFileSync(join(dir,'query.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}
