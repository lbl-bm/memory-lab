import {hash} from '../../src/config.mjs';
import {policy} from '../../toolbox/run.mjs';

// Paths and cross-object checks belong to the request, not the identity selector.
export function members(selection){
  return [selection,selection.also].filter((value,i)=>!i||value!=null).map((value,member)=>{
    const {also,link,paths,skip,...spec}=value;
    const specSha=hash(JSON.stringify(spec,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
      ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
    return {member,spec,specSha};
  });
}

// A post-seal replay can veto a judgement, never fill holes left by another member or run.
export function verifiedSource(alias,{op,member},evidence,replay){
  if(!['trace','check'].includes(op)||![0,1].includes(member))return false;
  const run=evidence[op],result=member?run?.also:run;
  if(result?.status!=='observed'||result.operation?.length!==policy.cycles+1||
    !result.peerAlive||result.alive?.length!==policy.cycles||!result.alive.every(Boolean))return false;
  const complete=op==='trace'
    ?result.paths?.length===policy.cycles&&result.paths.every(s=>s==='observed-path')
    :result.states?.some((row,i)=>!result.issues[i]&&row.length===policy.cycles+1&&
      row.slice(0,policy.cycles).every(s=>s==='identity-match'));
  if(!complete)return false;
  const declaration=members(run.selection)[member];
  return !!declaration&&replay.groups.some(g=>g.verified&&g.specSha===declaration.specSha&&
    g.sources.some(s=>s.alias===alias&&s.op===op&&s.sha===run.sha&&s.member===member));
}
