import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {json,digest} from './tools.mjs';
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
function indexedEdges(heap,relevant){
  const m=heap.snapshot.meta,nf=m.node_fields,ef=m.edge_fields;
  const id=nf.indexOf('id'),ec=nf.indexOf('edge_count'),en=ef.indexOf('name_or_index'),
    kind=ef.indexOf('type'),to=ef.indexOf('to_node'),width=nf.length,step=ef.length,types=m.edge_types[kind];
  const result=new Map();let e=0;
  for(let n=0;n<heap.nodes.length;n+=width){
    const source=heap.nodes[n+id],end=e+heap.nodes[n+ec]*step;
    if(relevant.has(source)){
      const slots=[];for(let j=e;j<end;j+=step){
        const type=types[heap.edges[j+kind]],name=heap.strings[heap.edges[j+en]];
        if((type==='context'&&name==='this')||(type==='internal'&&['context','bound_this'].includes(name)))
          slots.push({sourceId:source,targetId:heap.nodes[heap.edges[j+to]+id],type,nameOrIndex:name});
      }result.set(source,slots);
    }e=end;
  }
  return result;
}
async function typedChecks(dir,points,transitions){
  const passed=transitions.map(()=>[]),read=[];
  for(let j=0;j<4;j++){
    const all=transitions.flatMap(t=>t.usualStageEdges[j].paths).flatMap(p=>p.suffix??[]);
    const b=await readFile(join(dir,'usual',points[j].path));read.push(digest(b));
    const slots=indexedEdges(JSON.parse(b),new Set(all.map(e=>e.sourceId)));
    transitions.forEach((t,i)=>{
      const p=t.usualStageEdges[j].paths;
      const chain=p[0]?.suffix;
      const shape=chain?.map(e=>e.type+'/'+e.nameOrIndex).join('>');
      const valid=p.length===1&&p[0].handler===t.usualHandler&&p[0].receiver!=null&&p[0].receiver===t.usualReceiver&&
        ['internal/bound_this','internal/context>context/this'].includes(shape)&&chain[0].sourceId===t.usualHandler&&chain.at(-1).targetId===t.usualReceiver&&
        chain.every((e,k)=>(k===0||chain[k-1].targetId===e.sourceId)&&
          (slots.get(e.sourceId)??[]).filter(a=>a.type===e.type&&a.nameOrIndex===e.nameOrIndex).length===1&&
          (slots.get(e.sourceId)??[]).some(a=>a.type===e.type&&a.nameOrIndex===e.nameOrIndex&&a.targetId===e.targetId))&&
        same(chain,t.usualStageEdges[0].paths[0]?.suffix);
      passed[i].push(Boolean(valid));
    });
  }return {passed,read};
}
export async function audit(dir,r13,r14,markdown){
  const paths=r14?.transitions??[],decisions=r14?.decisions??[],old=r13?.transitions??[];
  assert.equal(paths.length,old.length);
  for(const [i,t] of paths.entries()){const {actionEvidence,...raw}=t;assert.deepEqual(raw,old[i]);}
  assert.deepEqual(decisions.map(x=>[x.usualReceiver,x.priorStatus,x.priorReason,x.originalScopedPaths]),
    (r13?.decisions??[]).map(x=>[x.usualReceiver,x.status,x.reason,x.originalScopedPaths]));
  const shown=markdown.split('\n').filter(l=>/^\| (?:T|D|P)\d+ \|/.test(l));
  const series=await json(join(dir,'usual/series.json')),u=await json(join(dir,'usual/local.json')),r=await json(join(dir,'reference/local.json')),
    up=await json(join(dir,'usual/protocol.json')),rp=await json(join(dir,'reference/protocol.json'));
  const failures=[],records=[];
  if(r14?.status!=='compared'){
    assert.equal(shown.length,1);return {failures,records:[{key:'P0',kind:'pair',id:null,required:true,outcome:'unknown',reason:r14?.reason}],rawPaths:0,rawReceivers:0,visible:shown.length};
  }
  for(const arm of [u,r])for(const s of arm.stages){assert.deepEqual(s.before,s.after);assert.ok(s.before.every(o=>o.complete&&o.count===o.rows.length));}
  const {passed,read}=await typedChecks(dir,series.points.slice(1),paths);
  assert.deepEqual(read,u.stages.slice(2).map(s=>s.usualHeapSha256));
  const facts=paths.map((t,i)=>{
    const point=up.ready.before.find(o=>o.backendNodeId===u.stages[1].before.find(v=>v.scope===t.scope)?.owner);
    const original=point.entries.find(z=>z.handlerId===t.usualHandler&&z.type===t.event);
    const count=arm=>arm.stages.map(s=>s.before.find(o=>o.scope===t.scope).rows.filter(z=>
      z.type===t.event && z.capture===original?.capture && same(z.site,t.site)).length);
    const a=count(u),b=count(r),ready=a[0]===0&&b[0]===0&&a[1]===1&&b[1]===1&&!!t.site&&!t.once;
    return {index:i,receiver:t.usualReceiver,scope:t.scope,usual:a,reference:b,
      unique:ready,stable:passed[i].every(Boolean),released:a.slice(2).every(v=>v===0)&&b.slice(2).every(v=>v===0),
      kept:a.slice(2).every(v=>v===1)&&b.slice(2).every(v=>v===1)};
  });
  const scope=rp.action.scope,affected=facts.filter(x=>x.scope===scope&&x.reference.slice(2).every(v=>v===0)),subject=affected.length===1?affected[0]:null;
  const side=[up,rp].every(p=>p.pre.side===1&&p.pre.other==='active'&&p.post.every(s=>s.side===1&&s.other==='active'));
  const allowed=new Map();
  for(const f of facts){
    const t=paths[f.index];
    if(f.released&&f.unique&&f.scope===scope&&t.usualStageEdges.every(s=>s.paths.length===0))
      allowed.set(f.index,'locally-released');
    if(subject&&f!==subject&&facts.length===2&&subject.unique&&(subject.released||subject.stable)&&f.unique&&f.stable&&f.kept&&side&&
        f.receiver!==subject.receiver&&t.usualHandler!==paths[subject.index].usualHandler)
      allowed.set(f.index,'unaffected-current-member');
  }
  function add(key,kind,id,e,proof){
    const expected=proof!==undefined;
    const line=shown.find(s=>s.startsWith('| '+key+' |'));
    if(!line||!line.includes(e.requiresReview?' | required | ':' | audited | '))failures.push(key+' display/JSON mismatch');
    if(!e.requiresReview&&(!expected||proof!==e.outcome))failures.push(key+' lacked independent evidence');
    // Every unaudited or unresolved line remains part of the actual workload.
    records.push({key,kind,id,required:e.requiresReview||!expected,outcome:e.outcome,reason:e.reason,independentResolution:proof??null});
  }
  paths.forEach((t,i)=>add('T'+i,'path',t.usualReceiver,t.actionEvidence,allowed.get(i)));
  decisions.forEach((d,i)=>{
    const indexes=paths.flatMap((t,j)=>t.scope===scope&&t.usualReceiver===d.usualReceiver?[j]:[]);
    const disjoint=indexes.length>0&&indexes.every(j=>allowed.get(j)==='unaffected-current-member');
    add('D'+i,'receiver',d.usualReceiver,d.actionEvidence,disjoint?'unaffected-current-member':undefined);
  });
  assert.equal(shown.length,records.length);
  return {failures,records,rawPaths:paths.length,rawReceivers:decisions.length,visible:shown.length,checkedHeapHashes:read,observations:facts};
}
