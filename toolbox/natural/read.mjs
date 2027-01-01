import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {hash} from '../../src/config.mjs';
import {defaultDirectory,id,sha} from './client.mjs';

const types=['submission','check','delivery','followup','verification','assessment','work','close'];
const own=(e,s)=>e.projectId===s.projectId&&e.ticketId===s.ticketId&&e.scenarioHash===s.scenarioHash&&
  e.source===s.source&&e.toolHash===s.toolHash;
const unique=e=>JSON.stringify(e,(k,v)=>['at','started','elapsedMs','checkMs','blockingMs'].includes(k)?undefined:v);
const key=(e,s=e.submissionId)=>id(e.toolHash,e.ticketId,s);
const timestamp=e=>e?.at?Date.parse(e.at):NaN;

// Shards can arrive in any order. Use stable links and timestamps, never
// directory order. A partial final line belongs to the original writer.
export function readJournal(directory=defaultDirectory,source='natural'){
  if(!['natural','test','replay'].includes(source))throw Error('source');
  const base=join(directory,source),rows=new Map(),conflicts=new Set();
  const issues={partial:0,malformed:0,duplicates:0,conflicts:0,orphan:0,mismatch:0,late:0};
  const entries=dir=>readdirSync(dir,{withFileTypes:true});
  if(existsSync(base))for(const folder of entries(base)){
    if(!folder.isDirectory()||!sha(folder.name))continue;
    const dir=join(base,folder.name);
    for(const file of entries(dir)){
      if(!file.isFile()||!file.name.endsWith('.jsonl'))continue;
      const lines=readFileSync(join(dir,file.name),'utf8').split('\n');
      if(lines.pop())issues.partial++;
      for(const line of lines){
        try{
          const e=JSON.parse(line);
          if(e.v!==1||e.projectId!==folder.name||source!==e.source||!types.includes(e.type)||
            ![e.eventId,e.ticketId,e.submissionId,e.toolHash].every(sha))throw Error();
          const old=rows.get(e.eventId);
          if(!old)rows.set(e.eventId,e);
          else if(unique(e)!==unique(old))conflicts.add(e.eventId);
          else{
            issues.duplicates++;
            if(timestamp(e)<timestamp(old))rows.set(e.eventId,e);
          }
        }catch{issues.malformed++;}
      }
    }
  }
  for(const k of conflicts)rows.delete(k);
  issues.conflicts=conflicts.size;
  const all=[...rows.values()].sort((a,b)=>timestamp(a)-timestamp(b));
  const index=type=>new Map(all.filter(e=>e.type===type).map(e=>[key(e),e]));
  const subs=index('submission'),closes=new Map(),changed=new Map();
  for(const e of all){
    if(e.type==='close'&&subs.has(key(e)))closes.set(e.ticketId,e);
    if(e.type==='submission'&&e.parentId&&!changed.has(key(e,e.parentId)))changed.set(key(e,e.parentId),e);
  }
  const checks=new Map(),verified=new Map(),accepted=[];
  function mismatch(){issues.mismatch++;return false;}
  function orphan(){issues.orphan++;return false;}
  function linked(e){
    const s=subs.get(key(e));
    if(!s)return orphan();
    if(!own(e,s))return mismatch();
    if(s.parentId){
      const parent=subs.get(key(e,s.parentId));
      if(!parent)return orphan();
      if(!own(s,parent)||timestamp(parent)>timestamp(s)||s.parentId===s.submissionId)return mismatch();
    }
    if(e.type==='check'){
      if(e.basis.startsWith('post-')&&(!s.scriptHash||s.scriptHash!==e.measuredScriptHash))return mismatch();
      if(e.message!==null&&(hash(e.message)!==e.responseHash||Buffer.byteLength(e.message)!==e.bytes))return mismatch();
      if(!Array.isArray(e.hints)||!e.hints.every(h=>h.hintId===id(e.checkId,h.mechanismId)))return mismatch();
      checks.set(key(e,e.checkId),e);
    }
    if(e.type==='verification'){
      if(e.independent===true&&(!s.contractHash||e.contractHash!==s.contractHash||
        e.inputHash!==s.inputHash||e.scriptHash!==s.scriptHash||!e.sessionHash||
        e.sessionHash===e.baselineSessionHash))return mismatch();
      verified.set(key(e,e.verificationId),e);
    }
    return true;
  }
  const related=all.filter(e=>{try{return linked(e);}catch{issues.malformed++;return false;}});
  function associate(e){
    if(e.type==='verification'&&e.independent===true&&related.some(c=>c.type==='check'&&
      key(e)===key(c)&&c.sessionHash===e.sessionHash))return mismatch();
    if(e.type==='followup'&&e.nextSubmissionId){
      const next=subs.get(key(e,e.nextSubmissionId));
      if(!next||!own(e,next)||next.parentId!==e.submissionId)return orphan();
    }
    if(!e.checkId||e.type==='check')return true;
    const c=checks.get(key(e,e.checkId));
    if(!c||c.submissionId!==e.submissionId)return orphan();
    const ids=e.visibleHintIds??e.hintIds??(e.hintId?[e.hintId]:[]);
    const hints=c.hints.filter(h=>ids.includes(h.hintId));
    if(ids.length!==hints.length)return mismatch();
    if(e.type==='delivery'&&['context-ack','returned'].includes(e.state)){
      const subset=hash(hints.map(h=>h.text).join('\n'));
      if(!e.visibleHash||e.visibleHash!==c.responseHash&&(!ids.length||e.visibleHash!==subset))return mismatch();
      const next=changed.get(key(e)),closed=closes.get(e.ticketId);
      if(timestamp(e)<timestamp(c))return mismatch();
      if(next&&timestamp(e)>=timestamp(next)||closed&&timestamp(e)>timestamp(closed)){
        issues.late++;
        return false;
      }
    }
    if(e.type==='assessment'){
      if(e.scope!==(c.basis==='pre-capture'?'original':'submitted'))return mismatch();
      if(e.verificationId&&verified.get(key(e,e.verificationId))?.submissionId!==e.submissionId)return orphan();
      if(e.supersedes){
        const old=rows.get(e.supersedes);
        if(old?.type!=='assessment'||old.checkId!==c.checkId||old.hintId!==e.hintId||!own(old,e))return mismatch();
      }
    }
    return true;
  }
  for(const e of related){
    try{if(associate(e))accepted.push(e);}catch{issues.malformed++;}
  }
  return {source,issues,events:accepted,counts:Object.fromEntries(types.map(t=>[t,accepted.filter(e=>e.type===t).length]))};
}
