import assert from 'node:assert/strict';
import {analyze} from '../experiments/exit-discovery/review.mjs';
import {usable} from './mechanism.mjs';

const distinct=rows=>new Set(rows).size===rows.length;
const same=rows=>new Set(rows).size===1;
const address=n=>n.definition&&[n.definition.file,n.definition.line,n.definition.column];

// A repeated class name or three live objects by themselves do not qualify.
// Require three different callbacks on strong native-to-application paths,
// with the same source and capture structure in all three generations.
function nativeCallbacks(paths){
  const heads=paths.map(path=>{
    const at=path.findIndex((n,i)=>n.type==='closure'&&path[i-1]?.type==='native');
    if(at<1||!path.slice(at).some(n=>n.to?.type==='context'||n.to?.name==='bound_this'))return;
    const closures=path.slice(at).filter(n=>n.type==='closure'&&n.definition);
    if(!closures.length)return;
    return {callback:path[at].id,signature:JSON.stringify([path[at-1].name,
      closures.map(n=>[address(n),n.to?.type]),path.slice(at).filter(n=>n.to?.type==='context').map(n=>n.to.name)])};
  });
  return heads.every(Boolean)&&distinct(heads.map(h=>h.callback))&&same(heads.map(h=>h.signature));
}

// An array reachable only through a private module context may be a cache.
// Public owner, ordered distinct indices and matching heap ids are necessary.
// New captures must additionally witness appends and no subsequent replacement.
function accumulation(paths,observations,frames){
  const owners=paths.map(p=>p.at(-2));
  if(!owners.every(n=>n?.name==='Array'&&n.to?.type==='element')||!same(owners.map(n=>n.id)))return;
  const indices=owners.map(n=>Number(n.to.name));
  if(!indices.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&(!i||n>indices[i-1])))return;
  const exposed=paths.every(p=>p.at(-3)?.to?.type==='property'&&/^Window\b/.test(p.at(-3).name));
  if(!exposed)return;
  const info={heapOwner:owners[0].id,indices};
  if(frames.every(f=>!('arrays' in f)&&!('untracked' in f)))return {...info,append:'unobserved'};
  if(frames.some(f=>!f.arrays||f.arrayLimit))return;
  const matches=frames.at(-1).arrays.filter(row=>observations.every((o,i)=>
    row.matches.some(([index,id])=>id===o.identity&&index===indices[i])));
  for(const {owner} of matches){
    const rows=frames.map(f=>f.arrays.find(a=>a.owner===owner));
    if(rows.some((r,i)=>!r||i&&r.length<rows[i-1].length))continue;
    if(observations.every((o,i)=>{
      const start=frames.findIndex(f=>f.stage==='before'&&f.cycle===o.cycle);
      const end=start+2,index=indices[i];
      return index>=rows[start].length&&index<rows[end].length&&rows.slice(end)
        .every(r=>r.matches.some(([at,id])=>at===index&&id===o.identity));
    }))return {...info,append:'observed',lengths:rows.map(r=>r.length)};
  }
}

export function discoverExits(frames,paths){
  const timeline=[0,1,2,3].flatMap(n=>['before','open','returned'].map(s=>[s,n])).concat([['followup',3]]);
  assert.deepEqual(frames.map(f=>[f.stage,f.cycle]),timeline,'Incomplete exit timeline');
  const {tracks,chains,limited,skipped}=analyze(frames,paths);
  const candidates=[];
  for(const track of tracks){
    const {observations:obs,cycles,path:position,live}=track;
    if(!['identity-and-history','persistence-only'].includes(track.reason))continue;
    const rows=obs.map(o=>paths[o.slot]);
    if(obs.length!==3||!distinct(obs.map(o=>o.identity))||!distinct(obs.map(o=>o.heapId))||
        !rows.every(r=>r?.status==='observed-path'&&usable(r.path)&&r.path.at(-1).id===r.id)){
      track.reason='incomplete-path';
      continue;
    }
    const traces=rows.map(r=>r.path),names=traces.map(p=>p.at(-1).name);
    let detail;
    if(track.reason==='identity-and-history')detail={depths:track.depths,history:chains[track.chain].motif};
    else if(nativeCallbacks(traces))track.reason='identity-and-native-callback';
    else{
      const array=accumulation(traces,obs,frames);
      if(!array)continue;
      track.reason='identity-and-array';
      detail={array};
    }
    candidates.push({position,cycles,live,evidence:track.reason,grade:'candidate',
      object:same(names)?names[0]:null,slots:obs.map(o=>o.slot),heapIds:obs.map(o=>o.heapId),...detail});
  }
  const untracked=frames.reduce((n,f)=>n+(f.untracked??0),0);
  const arrayLimit=frames.some(f=>f.arrayLimit);
  return {basis:'service-transitions',frameCount:frames.length,limited,skipped,untracked,arrayLimit,
    evidence:candidates.length?'candidate':limited||arrayLimit||untracked?'insufficient':'no-correlated-candidate',
    candidates,tracks,scope:'三轮身份变更与完整堆路径联合提出候选。未声明业务释放契约，不能据此判定泄漏或补丁成败。'};
}
