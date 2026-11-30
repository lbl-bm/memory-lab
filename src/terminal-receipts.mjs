import {readFile,stat} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {providerHash} from './terminal-provider.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex'),hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
const id=x=>Number.isSafeInteger(x)&&x>0;
const need=(v,r)=>{if(!v)throw Error(r);};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const only=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const stamp=p=>[p.phase,p.cycle,p.sha256];
const layout=[['baseline',0],['back',1],['back',2],['back',3],['followup',3]];
function validateLockRows(x) {
  need(only(x,['held','pending'])&&Array.isArray(x.held)&&Array.isArray(x.pending)&&x.held.length+x.pending.length<=32,'lock-table-unavailable-or-truncated');
  for(const l of [...x.held,...x.pending])need(only(l,['name','mode','clientId'])&&typeof l.name==='string'&&l.name.length<=256&&
    ['shared','exclusive'].includes(l.mode)&&typeof l.clientId==='string'&&l.clientId.length>0&&l.clientId.length<=128,'malformed-lock-row');
}
export function validateReceipt(s,b){
  need(only(b,['version','epoch','build','provider','origin','operation','scope','key','receiver','journal','points'])&&b.version===1,'unknown-receipt-format');
  const source=s.terminalSource;
  need(source&&source.provider===providerHash&&b.provider===providerHash&&hex(b.build)&&b.build===source.build&&source.origin===b.origin&&/^http:\/\/127\.0\.0\.1:\d+$/.test(b.origin),'unbound-automation-source');
  need(uuid(b.epoch)&&b.epoch===s.identity.epochId&&s.points.every(p=>p.epochId===b.epoch&&hex(p.sha256))&&eq(s.points.map(p=>[p.phase,p.cycle]),layout)&&
    eq(b.points,s.points.map(stamp))&&new Set(b.points.map(x=>x[2])).size===5,'unbound-snapshot-sequence');
  need(s.rootIds.length===1&&id(b.scope)&&id(b.receiver)&&new Set([s.rootIds[0],b.scope,b.receiver]).size===3&&uuid(b.key)&&uuid(b.operation),'ambiguous-scope-or-receiver');
  const pattern=['armed','request','completion','settled','settled','settled'],at=[1,1,1,2,3,4];
  need(Array.isArray(b.journal)&&b.journal.length===6,'missing-or-duplicate-receipt');
  for(const [i,e] of b.journal.entries()){
    need(only(e,['seq','kind','at','snapshot','operation','scope','receiver','value'])&&e.seq===i&&e.kind===pattern[i]&&e.at===at[i]&&e.snapshot===s.points[at[i]].sha256&&e.operation===b.operation&&e.scope===b.scope&&e.receiver===b.receiver,'unordered-or-mismatched-receipt');
  }
  const [armed,request,completion,...later]=b.journal;validateLockRows(armed.value);later.forEach(e=>validateLockRows(e.value));
  const held=armed.value.held.filter(l=>l.name===b.key),requestKind=request.value;
  need(held.length>0&&held.every(l=>l.mode==='shared')&&!armed.value.pending.some(l=>l.name===b.key),'no-initial-shared-use');
  if(requestKind==='park')return 'standby-observed';
  need(['abort','stream-close'].includes(requestKind),'terminal-action-unobserved');
  const c=completion.value;
  need(only(c,['native','retirementGranted']),'terminal-completion-unobserved');
  const n=c.native,done=requestKind==='abort'?(only(n,['operation','before','after'])&&n.operation==='abort'&&n.before===false&&n.after===true):(only(n,['operation','close','closed'])&&n.operation==='stream-close'&&n.close==='fulfilled'&&n.closed==='fulfilled');
  need(done,'terminal-completion-unobserved');
  if(c.retirementGranted!==true)return 'exclusive-retirement-not-granted';
  const initialClients=new Set(held.map(l=>l.clientId));let client=null;
  for(const e of later){
    const x=e.value;if(x.pending.some(l=>l.name===b.key))return 'subsequent-demand-observed';
    const locks=x.held.filter(l=>l.name===b.key);
    need(locks.length===1&&locks[0].mode==='exclusive'&&initialClients.has(locks[0].clientId)&&(!client||client===locks[0].clientId),'exclusive-retirement-unverified');
    client=locks[0].clientId;
  }
  return null;
}
function workMeter(){
  const work={cap:12000,limit:200000,charged:0,indexProbes:0,edges:0,comparisons:0,receiptBytes:0,hashBytes:0,ordinaryCensusIndexesUsed:0,extraHeapReads:0,extraHeapParses:0,extraIndexes:0};
  return {work,add(k,n=1){need(work.charged+n<=work.cap,'terminal-graph-budget');work[k]+=n;work.charged+=n;}};
}
function graph(heap,index,m){
  const meta=heap.snapshot.meta,nf=meta.node_fields,ef=meta.edge_fields,nw=nf.length,ew=ef.length;
  const idAt=nf.indexOf('id'),typeAt=nf.indexOf('type'),nameAt=nf.indexOf('name'),countAt=nf.indexOf('edge_count');
  const toAt=ef.indexOf('to_node'),kindAt=ef.indexOf('type'),slotAt=ef.indexOf('name_or_index');
  const nt=meta.node_types[typeAt],et=meta.edge_types[kindAt];
  function node(value){m.add('indexProbes');try{return index.describeNode(value);}catch(e){if(e.code==='target-not-found')return null;throw e;}}
  function slots(value){
    const from=node(value);if(from?.type!=='object')return [];
    const count=heap.nodes[from.nodeIndex*nw+countAt];need(count<=128,'outgoing-slice-limit');
    const first=index.outgoingStart(from.nodeIndex,m),rows=[];
    for(let i=first;i<first+count;i++){
      m.add('edges');m.add('comparisons',4);const off=i*ew,kind=et[heap.edges[off+kindAt]],label=heap.edges[off+slotAt],to=heap.edges[off+toAt];
      if(kind!=='property'&&kind!=='element')continue;const slot=kind==='property'?heap.strings[label]:label;
      if(kind==='property'&&slot==='__proto__')continue;
      rows.push({from:value,kind,slot,to:heap.nodes[to+idAt],type:nt[heap.nodes[to+typeAt]],name:heap.strings[heap.nodes[to+nameAt]]});
    }
    return rows;
  }
  function parents(target,chosen){
    m.add('indexProbes');const count=index.incomingCount(target);need(count<=128,'incoming-slice-limit');
    let exact=0,weak=0;const other=[];
    for(const e of index.incomingEdges(target)){
      m.add('edges');m.add('comparisons',4);if(e.type==='weak'){weak++;continue;}
      if(e.source.id===chosen.from&&e.type===chosen.kind&&e.nameOrIndex===chosen.slot)exact++;
      else other.push({sourceId:e.source.id,type:e.type,slot:e.nameOrIndex});
    }
    return {exact,weak,other};
  }
  return {node,slots,parents};
}
const minimal=e=>({from:e.from,kind:e.kind,slot:e.slot,to:e.to});
export async function prepareTerminal(s,path,diagnostic=false){
  const meter=workMeter(),proof={status:'unknown',reason:null,stages:[],work:meter.work,scope:'One declared automation scope, native receiver and observed use. Business anomaly and future use outside this protocol remain unknown.'};
  let b,seed=null;
  try{
    const d=s.terminalReceipt;need(d,'terminal-receipt-missing');need(only(d,['path','sha256'])&&typeof d.path==='string'&&hex(d.sha256),'bad-receipt-descriptor');
    const f=resolve(dirname(path),d.path);need((await stat(f)).size<=65536,'receipt-byte-limit');
    const bytes=await readFile(f);proof.work.receiptBytes=bytes.length;
    need(bytes.length<=65536&&hash(bytes)===d.sha256,'receipt-digest-mismatch');b=JSON.parse(bytes);
    proof.reason=validateReceipt(s,b);
    proof.source={epoch:b.epoch,build:b.build,origin:b.origin,operation:b.operation,scope:b.scope,receiver:b.receiver,receiptSha256:d.sha256};
  }catch(e){proof.reason=e.code==='ENOENT'?'terminal-receipt-missing':e.message;}
  const bind=(bytes,i)=>{if(!b||proof.reason)return;proof.work.hashBytes+=bytes.length;if(hash(bytes)!==s.points[i].sha256)proof.reason='ordinary-snapshot-digest-mismatch';};
  function observe(heap,index,i){
    if(proof.reason||!i)return;
    try{
      proof.work.ordinaryCensusIndexesUsed++;const g=graph(heap,index,meter),root=s.rootIds[0];
      const key=g.slots(b.scope).filter(e=>e.type==='string'&&e.name===b.key);need(key.length===1,'scope-key-not-in-ordinary-heap');
      const roots=g.slots(root),matches=[];
      for(const edge of roots){
        if(edge.type!=='object'||[root,b.scope,b.receiver].includes(edge.to))continue;
        const children=g.slots(edge.to);meter.add('comparisons',2*children.length);
        const a=children.filter(c=>c.to===b.scope),r=children.filter(c=>c.to===b.receiver);
        if(a.length===1&&r.length===1)matches.push({owner:minimal(edge),receiver:minimal(r[0]),scope:minimal(a[0])});
      }
      const stage={at:s.points[i].phase,cycle:s.points[i].cycle,snapshot:s.points[i].sha256,scopeKey:minimal(key[0]),matches};proof.stages.push(stage);
      if(i===1){need(matches.length===1,'ambiguous-or-missing-active-receiver');seed=matches[0];return;}
      const alive=!!g.node(seed.owner.to);stage.wrapperObserved=alive;
      if(!alive){need(matches.length===0,'changed-wrapper-identity');return;}
      need(matches.length===1&&eq(matches[0],seed),'original-slot-or-receiver-changed');
      stage.incoming=g.parents(seed.owner.to,seed.owner);
      need(stage.incoming.exact===1&&!stage.incoming.other.length,'other-or-opaque-owner');
    }catch(e){proof.reason=e.message;}
  }
  function finish(ranking,pathEdges){
    const w=proof.work;w.literalEdges=pathEdges;w.totalGraphWork=w.charged+pathEdges;need(w.totalGraphWork<=w.limit,'total-graph-budget');
    let ranked=ranking;
    if(!proof.reason){
      const post=proof.stages.slice(1);
      if(post.length!==3)proof.reason='missing-post-checkpoint';
      else if(post.every(s=>!s.wrapperObserved)){proof.status='released-from-observed-heaps';proof.reason='released-at-all-post-checkpoints';}
      else if(!post.every(s=>s.wrapperObserved))proof.reason='inconsistent-post-checkpoints';
      else{
        const target=seed.owner.to,row=ranking.unranked.find(x=>x.nodeId===target);
        if(!row)proof.reason=ranking.ranked.some(x=>x.nodeId===target)?'already-ranked':'outside-original-selection';
        else if(!diagnostic){proof.status='unknown';proof.reason='future-use-through-same-store-unresolved';proof.scopedCandidate={nodeId:target,owner:seed.owner,receiver:seed.receiver,scope:seed.scope};}
        else {const {reason,...rest}=row;const added={...rest,rank:ranking.ranked.length+1,growthBasis:'completed-scoped-use',status:'persistent-retention-lead',holderId:seed.owner.from,rootId:seed.owner.from,consecutiveCloses:2,
          terminalWitness:{checkpoints:proof.stages.map(s=>[s.at,s.cycle]),owner:seed.owner,receiver:seed.receiver,scope:seed.scope}};
          ranked={...ranking,status:'leads-found',ranked:[...ranking.ranked,added],unranked:ranking.unranked.filter(x=>x!==row)};
          proof.status='scoped-retention-lead';proof.added=target;
        }
      }
    }
    return {proof,ranking:ranked};
  }
  function reserveJoin(count){if(!proof.reason){try{meter.add('comparisons',3*count+16);proof.work.reservedJoin=3*count+16;}catch(e){proof.reason=e.message;}}}
  return {proof,bind,observe,finish,reserveJoin,needsBinding:()=>!!b&&!proof.reason};
}
