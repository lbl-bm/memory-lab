import {createHash} from 'node:crypto';
import {open,readFile,realpath,stat} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';

const maxWork=60000, perOwner=256, maxBytes=256*1024**2;
const hash=b=>createHash('sha256').update(b).digest('hex'), key=JSON.stringify;
const goodHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const need=(v,r)=>{if(!v)throw Error(r);};
const uint=n=>Number.isSafeInteger(n)&&n>=0;
function meter(){
  const work={limit:maxWork,combinedLimit:200000,charged:0,decoderRecords:0,directoryNodes:0,indexProbes:0,edges:0,comparisons:0,activeBytes:0};
  return {work,add(k,n=1){need(uint(n)&&uint(work[k]),'invalid-aba-work');if(work.charged+n>maxWork){work.denied={k,n};throw Error('aba-work-limit');}work[k]+=n;work.charged+=n;}};
}
function layout(h){
  const m=h?.snapshot?.meta,n=m?.node_fields,e=m?.edge_fields;
  need(Array.isArray(n)&&Array.isArray(e)&&Array.isArray(h.nodes)&&Array.isArray(h.edges)&&Array.isArray(h.strings),'invalid-active-layout');
  const f=Object.fromEntries(n.map((k,i)=>[k,i])),g=Object.fromEntries(e.map((k,i)=>[k,i]));
  need(['id','type','edge_count'].every(k=>uint(f[k]))&&['to_node','type','name_or_index'].every(k=>uint(g[k])),'invalid-active-metadata');
  need(n.length&&e.length&&h.nodes.length===h.snapshot.node_count*n.length&&h.edges.length===h.snapshot.edge_count*e.length,'invalid-active-size');
  return {f,g,nw:n.length,ew:e.length,nt:m.node_types[f.type],et:m.edge_types[g.type]};
}
// B is an extra cold input. Charge each native node record used to form the sparse
// outgoing directory. JSON.parse materializes the full edge table; the strict mode also
// charges its records before that read. The scoped search interprets only reached edges.
function activeIndex(h,l,m){
  const n=h.snapshot.node_count;m.add('directoryNodes',n);
  const ids=new Map(),starts=new Uint32Array(n);let edge=0;
  for(let i=0;i<n;i++){
    const at=i*l.nw,id=h.nodes[at+l.f.id],cnt=h.nodes[at+l.f.edge_count];
    need(uint(id)&&!ids.has(id)&&uint(cnt)&&cnt<=h.snapshot.edge_count-edge,'invalid-active-directory');
    ids.set(id,i);starts[i]=edge;edge+=cnt;
  }
  need(edge===h.snapshot.edge_count,'invalid-active-edge-count');
  return {describeNode(id){const i=ids.get(id);need(i!==undefined,'declared-root-missing-in-active');return {nodeIndex:i,type:l.nt[h.nodes[i*l.nw+l.f.type]]};},outgoingStart(i){return starts[i];}};
}
function graph(h,l,idx,roots,m,wantFamilies=false){
  const cache=new Map();
  function slots(id){
    if(cache.has(id))return cache.get(id);
    m.add('indexProbes');const node=idx.describeNode(id),fields=new Map();let proto=null,protoCount=0,ignored=0;
    if(node.type==='object'){
      const at=node.nodeIndex*l.nw,count=h.nodes[at+l.f.edge_count];need(count<=perOwner,'owner-slice-cap');
      const begin=idx.outgoingStart(node.nodeIndex,m);
      for(let p=begin;p<begin+count;p++){
        m.add('edges');const off=p*l.ew,kind=l.et[h.edges[off+l.g.type]],raw=h.edges[off+l.g.name_or_index],to=h.edges[off+l.g.to_node];
        need(typeof kind==='string'&&uint(to)&&to<h.nodes.length&&to%l.nw===0,'invalid-local-edge');
        if(kind!=='element'&&kind!=='property'){ignored++;continue;}
        const label=kind==='element'?raw:h.strings[raw];
        need(kind==='element'?uint(label):typeof label==='string','invalid-data-slot');
        const type=l.nt[h.nodes[to+l.f.type]],target=h.nodes[to+l.f.id];
        if(kind==='property'&&label==='__proto__'){protoCount++;if(['object','closure'].includes(type))proto=target;continue;}
        if(type!=='object')continue;
        const k=key([kind,label]);need(!fields.has(k),'ambiguous-data-slot');fields.set(k,target);
      }
    }
    const v={type:node.type,fields,proto:protoCount===1?proto:null,ignored};cache.set(id,v);return v;
  }
  const holders=new Map(),occurrences=new Map();let supportedRoots=0;
  for(const root of roots){
    const r=slots(root);if(r.type!=='object')continue;supportedRoots++;
    for(const [first,owner] of r.fields){
      if(owner===root)continue;const second=slots(owner);
      const branch=key([root,first]);holders.set(branch,{root,first,owner,fields:second.fields});
      for(const [slot,target] of second.fields){
        if(target===root||target===owner)continue;
        const o={branch,root,first,owner,slot,target};if(!occurrences.has(target))occurrences.set(target,[]);occurrences.get(target).push(o);
      }
    }
  }
  need(supportedRoots>0,'no-declared-ordinary-object-root');
  const families=new Map();
  if(wantFamilies)for(const [id,rows] of occurrences){
    m.add('comparisons',rows.length);if(new Set(rows.map(r=>r.owner)).size>=2)families.set(id,slots(id).proto);
  }
  return {holders,occurrences,families,supportedRoots};
}
async function activeHeader(path){
  const fd=await open(path,'r');
  try{
    const prefix=Buffer.alloc(65536),{bytesRead}=await fd.read(prefix,0,prefix.length,0);
    const text=prefix.toString('utf8',0,bytesRead),marker=/,\s*"nodes"\s*:\s*\[/.exec(text);
    need(marker,'unsupported-active-header');const snap=JSON.parse(text.slice(0,marker.index)+'}').snapshot;
    need(uint(snap?.node_count)&&uint(snap?.edge_count),'invalid-active-header');
    return {nodes:snap.node_count,edges:snap.edge_count,headerBytes:bytesRead};
  }finally{await fd.close();}
}
export function ownershipRun(series,manifest,coldAudit=false){
  const m=meter(),stages=[];let reason=null,active=null,activeDigest=null;
  const src=series.abaActive,points=series.points;
  if(!src)reason='ordinary-active-checkpoint-missing';
  else if(src.phase!=='active'||src.cycle!==1||src.epochId!==series.identity?.epochId||!goodHash(src.sha256)||typeof src.path!=='string'||
      points.at(-1)?.phase!=='followup'||points.some(p=>p.epochId!==src.epochId||!goodHash(p.sha256)))reason='unbound-ordinary-aba-input';
  function fail(r){reason??=r;}
  return {work:m.work,fail,bind(bytes,i){if(!reason&&hash(bytes)!==points[i].sha256)fail('ordinary-stage-digest-mismatch');},
    stage(h,idx){if(reason)return;try{stages.push(graph(h,layout(h),idx,series.rootIds,m));}catch(e){fail(e.message);}},
    async compare(indexes){
      const result={status:'unknown',reason,witnesses:[],stages:points.map(p=>[p.phase,p.cycle]),work:m.work,
        scope:'Two observed data slots from caller-declared ordinary JS object roots. A selected lead can also represent intentional standby. Anomaly and unique cause remain unknown.'};
      try{
        if(reason)return result;
        const paths=await Promise.all([src,...points].map(p=>realpath(resolve(dirname(manifest),p.path))));
        need(new Set(paths).size===paths.length&&src.sha256!==points[0].sha256,'reused-active-checkpoint');
        const info=await stat(paths[0]);need(info.size<=maxBytes,'active-byte-limit');
        const header=await activeHeader(paths[0]);
        Object.assign(m.work,{coldAudit,headerBytes:header.headerBytes,activeInputBytes:info.size,declaredActiveNodes:header.nodes,declaredActiveEdges:header.edges});
        if(coldAudit){
          const records=header.nodes+header.edges;
          if(records+header.nodes+m.work.charged>maxWork){result.reason='cold-active-decoder-budget';return result;}
          m.add('decoderRecords',records);
        }
        const bytes=await readFile(paths[0]);m.work.activeBytes=bytes.length;
        need(bytes.length<=maxBytes&&hash(bytes)===src.sha256,'active-digest-mismatch');activeDigest=src.sha256;
        const h=JSON.parse(bytes),l=layout(h);need(h.snapshot.node_count===header.nodes&&h.snapshot.edge_count===header.edges,'active-header-changed');active=graph(h,l,activeIndex(h,l,m),series.rootIds,m,true);
        const baseline=stages[0],post=stages.slice(1);need(stages.length===points.length,'incomplete-ordinary-checkpoints');
        function stageSlot(stage,o){m.add('comparisons');const b=stage.holders.get(o.branch);return b?.owner===o.owner?b.fields.get(o.slot):undefined;}
        const samples=[];
        for(const [id,family] of active.families){
          m.add('indexProbes');if(!family||indexes[0].allIds.has(id))continue;
          const seen=active.occurrences.get(id);
          for(const temporary of seen){
            const home=stageSlot(baseline,temporary);if(home===undefined||home===id||!post.every(s=>stageSlot(s,temporary)===home))continue;
            for(const retained of seen){
              m.add('comparisons');
              if(temporary.root!==retained.root||temporary.owner===retained.owner||baseline.holders.get(retained.branch)?.owner!==retained.owner)continue;
              const states=post.map(s=>stageSlot(s,retained));
              if(!post.every(s=>s.holders.get(retained.branch)?.owner===retained.owner))continue;
              m.add('indexProbes');
              const gone=!indexes.at(-1).allIds.has(id);
              samples.push({id,family,home,temporary,retained,states,gone,stable:states.every(n=>n===id),released:gone&&states.every(n=>n!==id)});
            }
          }
        }
        // Every matched peer is preserved; there is no winner from ID or input ordering.
        for(const s of samples.filter(x=>x.stable)){
          const peers=samples.filter(p=>{m.add('comparisons');return p.released&&p.id!==s.id&&p.family===s.family&&p.temporary.branch===s.temporary.branch&&
            p.retained.branch===s.retained.branch&&p.temporary.slot!==s.temporary.slot&&p.retained.slot!==s.retained.slot;});
          if(!peers.length)continue;
          result.witnesses.push({target:s.id,root:s.temporary.root,prototypeId:s.family,baselineHome:s.home,temporary:s.temporary,retained:s.retained,
            activeSha256:activeDigest,after:post.map((_,i)=>({phase:points[i+1].phase,cycle:points[i+1].cycle,restored:s.home,retained:s.states[i]})),
            releasedPeers:peers.map(p=>({id:p.id,temporary:p.temporary,retained:p.retained,baselineHome:p.home,absentAtFollowup:p.gone})),
            interpretation:'Repeated asymmetric retention after slot restoration. Future reuse is unobserved.'});
        }
        result.status='examined';result.reason=result.witnesses.length?null:'no-complete-restoration-with-released-peer';
      }catch(e){result.reason=e.message;result.witnesses=[];}
      return result;
    }};
}
export function finishOwnership(proof,ranking,examinedEdges){
  proof.work.literalEdges=examinedEdges;proof.work.totalGraphWork=proof.work.charged+examinedEdges;
  proof.work.coldRecordCeiling=proof.work.totalGraphWork+(proof.work.activeBytes&&!proof.work.coldAudit?(proof.work.declaredActiveEdges+proof.work.declaredActiveNodes):0);
  const ids=new Set(proof.witnesses.map(w=>w.target)),base=new Set(ranking.ranked.map(r=>r.nodeId));
  const added=ranking.unranked.filter(r=>ids.has(r.nodeId)&&!base.has(r.nodeId)).map(r=>r.nodeId);
  const start=ranking.ranked.length+1,end=ranking.ranked.length+added.length;
  proof.challenger={added:added.map(nodeId=>({nodeId,tie:[start,end]})),outsideSelection:[...ids].filter(id=>!base.has(id)&&!added.includes(id)),unchangedPrefix:[...base]};
  proof.decision='exploratory-only-unknown-business-lifetime';
  return proof;
}
