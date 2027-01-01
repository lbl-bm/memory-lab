// Operator/host API. Nothing on the submission path waits for the journal,
// another browser, a model, a network request or an acknowledgement.
import {fork} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {hash} from '../../src/config.mjs';
import {root} from '../lib.mjs';

export const id=(...parts)=>hash(JSON.stringify(parts));
export const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)?s:null;
export const defaultDirectory=join(root,'runs/natural-repairs');
const sourceDefault=()=>['test','replay'].includes(process.env.MEMORY_LAB_SOURCE)?process.env.MEMORY_LAB_SOURCE:'natural';
const workerFile=join(import.meta.dirname,'writer.mjs');
const opaque=s=>typeof s==='string'&&s.length&&s.length<=512?id(s):null;
const input=r=>r&&typeof r.dir==='string'&&r.dir.length<=4096?{dir:r.dir,sha:sha(r.sha)}:null;

export function createRepairJournal({directory=process.env.MEMORY_LAB_JOURNAL_DIR??defaultDirectory,
  source=sourceDefault(),capacity=64,timeoutMs=15000,enabled=process.env.MEMORY_LAB_RECORDING!=='off'}={}){
  const pending=new Map(),active=new Map(),waiting=new Set();
  const stats={accepted:0,written:0,dropped:0,errors:0,duplicates:0,late:0};
  let child,scheduled=false,closed=false,seq=0;
  const finish=()=>{
    if(!pending.size)for(const done of waiting)done();
  };
  function lose(proc){
    if(proc!==child)return;
    child=null;
    for(const [key,p] of pending){
      if(!p.sent)continue;
      clearTimeout(p.timer);
      pending.delete(key);
      stats.errors++;
    }
    finish();
  }
  function start(){
    // A Windows command may exit before the writer has even entered Node.
    // Let the child drain the OS channel independently. It exits on EOF.
    const proc=fork(workerFile,[source,directory],{execArgv:[],windowsHide:true,detached:true,
      stdio:['ignore','ignore','ignore','ipc']});
    child=proc;
    proc.on('error',()=>lose(proc));
    proc.on('exit',()=>lose(proc));
    proc.on('message',msg=>{
      if(child!==proc)return;
      const p=pending.get(msg.seq);
      if(!p)return;
      clearTimeout(p.timer);
      pending.delete(msg.seq);
      if(msg.error)stats.errors++;
      stats.written+=msg.written??0;
      stats.duplicates+=msg.duplicates??0;
      if(msg.offer){
        const current=active.get(p.job.ref.ticketId);
        if(current?.ref.checkId===p.job.ref.checkId){
          if(!current.sent)current.offer=msg.offer;
        }else{
          stats.late++;
          enqueue(p.job.ref,'delivery',{state:'late'});
        }
      }
      finish();
    });
    proc.unref();
    proc.channel.unref();
    return proc;
  }
  function send(){
    scheduled=false;
    for(const [key,p] of pending){
      if(p.sent)continue;
      p.sent=true;
      try{
        const proc=child??start();
        p.timer=setTimeout(()=>{
          if(child===proc){lose(proc);try{proc.kill();}catch{}}
        },timeoutMs).unref();
        proc.send({seq:key,...p.job},error=>{if(error)lose(proc);});
      }catch{
        clearTimeout(p.timer);
        pending.delete(key);
        stats.errors++;
      }
    }
    finish();
  }
  function enqueue(ref,type,data){
    if(!enabled||closed)return false;
    if(!ref||pending.size>=capacity){stats.dropped++;return false;}
    try{
      const job={type,ref,data,at:new Date().toISOString()};
      const body=JSON.stringify(job);
      if(body.length>32768){stats.dropped++;return false;}
      pending.set(++seq,{job:JSON.parse(body)});
      stats.accepted++;
      if(!scheduled){scheduled=true;setImmediate(send);}
      return true;
    }catch{stats.errors++;return false;}
  }
  const current=ref=>ref&&active.get(ref.ticketId)?.ref.checkId===ref.checkId?active.get(ref.ticketId):null;
  function submit(value){
    if(!enabled||closed)return null;
    try{
      const projectId=opaque(value.projectId),scenarioHash=sha(value.scenarioHash);
      const ticket=opaque(value.ticketId),version=opaque(value.version);
      if(!projectId||!ticket||!version){stats.dropped++;return null;}
      const ticketId=id(projectId,ticket,scenarioHash),patchHash=sha(value.patchHash);
      const submissionId=id(ticketId,version,patchHash);
      const evidence=input(value.evidence),pre=value.basis==='pre-capture';
      const checkId=id(submissionId,evidence?.sha,pre);
      const entry=value.entry??'host';
      const kind=entry==='host'?'fix':entry==='repair-trial'?'trial':'observation';
      if(!['host','repair-trial','bound-after'].includes(entry)){stats.dropped++;return null;}
      const previous=active.get(ticketId);
      const ref=Object.freeze({projectId,ticketId,submissionId,scenarioHash,checkId,patchHash,
        inputHash:sha(value.inputHash),scriptHash:sha(value.scriptHash),contractHash:sha(value.contractHash),
        evidenceHash:evidence?.sha??null,kind,entry});
      if(previous?.ref.submissionId===submissionId){
        if(['scriptHash','inputHash','contractHash','kind'].some(k=>previous.ref[k]!==ref[k])){
          active.delete(ticketId);
          stats.errors++;
          return null;
        }
        if(previous.ref.checkId===checkId){stats.duplicates++;return previous.ref;}
      }
      const prior=value.previous??previous?.ref;
      if(prior&&prior.ticketId!==ticketId){stats.dropped++;return null;}
      const parent=prior&&prior.submissionId!==submissionId?prior:null;
      const data={parent,artifactRef:sha(value.artifactRef),evidence,pre,
        returnedHash:sha(value.returnedHash),failed:value.failed===true,
        checkMs:value.checkMs,trialMs:value.trialMs,started:value.started,
        identity:value.identity?{target:value.identity.target,exit:value.identity.exit}:null};
      if(!enqueue(ref,'submission',data))return null;
      if(previous?.offer&&!previous.sent)enqueue(previous.ref,'delivery',{state:'late'});
      active.set(ticketId,{ref,sent:!!data.returnedHash});
      // Bound state for unclosed or abandoned hosts. Eviction never sends a stale hint.
      if(active.size>256)active.delete(active.keys().next().value);
      return ref;
    }catch{stats.errors++;return null;}
  }
  function deliver(ref,state,visibleHash=null,visibleHintIds=[]){
    const c=current(ref);
    const actual=c?state:'late';
    if(c)c.sent=true;
    if(!c)stats.late++;
    return enqueue(ref,'delivery',{state:actual,visibleHash,visibleHintIds});
  }
  function close(ref,reason='unknown'){
    const c=current(ref);
    if(!c)return false;
    if(c.offer&&!c.sent)enqueue(ref,'delivery',{state:'not-sent'});
    active.delete(ref.ticketId);
    return enqueue(ref,'close',{reason});
  }
  return {
    submit,deliver,close,
    // Poll only when preparing an existing response for this exact revision.
    offer(ref){const c=current(ref);return c&&!c.sent&&c.offer?structuredClone(c.offer):null;},
    verify(ref,value){
      try{
        const {baseline,session,targetIdentity,exited,evidenceRef}=value;
        const data={baseline:input(baseline),session:input(session),targetIdentity,exited,evidenceRef:sha(evidenceRef)};
        if(enqueue(ref,'verification',data))
          return id(ref.submissionId,data.baseline?.sha,data.session?.sha,data.evidenceRef);
      }catch{stats.errors++;}
      return null;
    },
    followup:(ref,data)=>enqueue(ref,'followup',data),
    assess:(ref,data)=>enqueue(ref,'assessment',data),
    work:(ref,data)=>enqueue(ref,'work',data),
    health:()=>({...stats,pending:pending.size,enabled}),
    // Explicit drain for tests and maintenance only. No production caller awaits it.
    drain(){
      if(!pending.size)return Promise.resolve(true);
      return new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);waiting.delete(done);resolve(!pending.size);};
        const timer=setTimeout(done,timeoutMs+1000);
        waiting.add(done);
      });
    },
    stop(){
      closed=true;
      if(child?.connected)try{child.disconnect();}catch{}
      active.clear();
    }
  };
}

let daily;
export const dailyJournal=()=>daily??=createRepairJournal();
export function recordInspection(receipt,checkMs,journal=dailyJournal()){
  try{
    const {project:p,sessionSha256:version=randomUUID(),repairCoverage:check}=receipt;
    return journal.submit({...p,projectId:p.id,ticketId:version,version,entry:'bound-after',
      evidence:check&&{dir:receipt.directory,sha:version},checkMs,failed:!check,
      started:check&&new Date(Date.now()-checkMs).toISOString(),returnedHash:check&&hash(check.message)});
  }catch{return null;}
}
export function recordTrial({project:p,patchHash,before,session,coverage,identity,trialMs,started},journal=dailyJournal()){
  try{
    const version=session?.sha??randomUUID();
    const base={...p,projectId:p.id,ticketId:version,version,entry:'repair-trial',patchHash,trialMs,started};
    if(before)journal.submit({...base,basis:'pre-capture',evidence:before.session,identity:before.identity,
      returnedHash:hash(before.coverage.message)});
    return journal.submit({...base,evidence:session,identity,failed:!session,
      returnedHash:coverage&&hash(coverage.message)});
  }catch{return null;}
}
