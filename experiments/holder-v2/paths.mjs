import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inside,digest} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';

// Keep rejected inputs out of the renderer, but keep their place in the result.
export function planPaths(paths) {
  assert(Array.isArray(paths)&&paths.length>=1&&paths.length<=8);
  const blocked=key=>/^(?:__ml|__proto__$|constructor$|prototype$)/.test(key);
  const item=(list,i)=>Object.getOwnPropertyDescriptor(list,i)?.value;
  return Array.from({length:paths.length},(_,i)=>{
    const id='p'+(i+1);
    const input=item(paths,i);
    if(!Array.isArray(input)||input.length<2||input.length>17)return {id,problem:'invalid-path'};
    const parts=Array.from({length:input.length},(_,j)=>item(input,j));
    if(parts.some(k=>typeof k!=='string'))return {id,problem:'invalid-path'};
    const [anchor,...path]=parts;
    if(blocked(anchor)||!/^[\w$.-]{1,96}$/.test(anchor))return {id,problem:'unsupported-field'};
    for(const key of path) {
      if(blocked(key)||!/^(?:[\w$./-]{1,96}|@(?:items|values|keys|set|props|base|get:[\w.-]{1,96}))$/.test(key)||
        key.startsWith('@get:')&&blocked(key.slice(5)))return {id,problem:'unsupported-field'};
    }
    return {id,anchor,path};
  });
}

export function freezePlan(plan,oldRoot) {
  assert.equal(plan.format,'holder-plan/1');
  assert(Array.isArray(plan.claims) && plan.claims.length>=2 && plan.claims.length<=8);
  const tags=new Set(), paths=new Set();
  return plan.claims.map(({id,anchor,path,source})=>{
    assert.match(id,/^[\w-]{1,60}$/);
    assert.match(anchor,/^(?:element:)?[\w-]{1,60}$/);
    assert(!tags.has(id));tags.add(id);
    assert(Array.isArray(path) && path.length>=1 && path.length<=16);
    for(const key of path) {
      assert.match(key,/^(?:@(base|items|keys|values|set|props|get:[\w.-]{1,100}|boundThis|boundArg:\d{1,2})|[\w$.-]{1,100})$/);
      if(key.startsWith('@bound'))assert.equal(key,path.at(-1));
      assert(!/^(?:__ml|__proto__$|constructor$|prototype$)/.test(key));
    }
    const k=JSON.stringify([anchor,path]);
    assert(!paths.has(k)); paths.add(k);
    const {file,line}=source;
    assert(!file.includes('\\') && !file.includes('..') && !file.includes(':') && !file.startsWith('/'));
    const f=inside(oldRoot,file);
    const lines=readFileSync(f,'utf8').replaceAll('\r\n','\n').split('\n');
    assert(Number.isInteger(line)&&line>0&&lines[line-1]?.trim());
    return {id,anchor,path,source:{file,line,sha256:digest(f),lineHash:hash(lines[line-1]),kind:'source-hypothesis'}};
  });
}

// Serialized into the renderer. Operate synchronously, after the final sample.
// Do not return a JS object from the application or enumerate arbitrary key names in the result.
export function inspectPaths({anchors,claims,refs=globalThis.__mlRouteRefs,collect=false}) {
  const start=performance.now();
  const values=refs.map(ref=>ref.deref());
  const pending=[];
  const rows=[];
  const object=x=>x!==null && (typeof x==='object'||typeof x==='function');
  const slots=new Map();
  values.forEach((value,slot)=>{
    if(!object(value))return;
    if(!slots.has(value))slots.set(value,[]);
    slots.get(value).push(slot);
  });
  const count=Math.max(1,claims.filter(c=>!c.problem).length);
  const maxVisits=Math.min(4096,Math.floor(10000/count));
  const blocked=key=>/^(?:__ml|__proto__$|constructor$|prototype$)/.test(key);
  for(const {id,anchor,path,problem:rejected} of claims) {
    if(rejected){
      rows.push({id,problem:rejected,visits:0,matches:[]});
      continue;
    }
    const deadline=Math.min(start+100,performance.now()+100/count);
    const matches=[],visited=new Set(),matched=new Set(),before=pending.length;
    let visits=0,problem=null;
    function fail(reason) {
      problem=reason;
      throw Error(reason);
    }
    function own(obj,key) {
      if(blocked(key))fail('unsupported-field');
      const d=Object.getOwnPropertyDescriptor(obj,key);
      if (!d)fail('missing-field');
      if (!('value' in d))fail('accessor');
      return d.value;
    }
    function charge() {
      if(visits>=maxVisits||performance.now()>=deadline)fail('limit');
      visits++;
    }
    function visit(x,depth,positions) {
      charge();
      if (!object(x)) {
        if (depth<path.length && x!=null)fail('unexpected-value');
        return;
      }
      if (visited.has(x))fail('cycle');
      if (depth===path.length) {
        if(slots.has(x)&&!matched.has(x)){
          matched.add(x);
          for(const slot of slots.get(x))matches.push({slot,positions});
        }
        return;
      }
      const step=path[depth];
      visited.add(x);
      if(step.startsWith('@bound')) {
        if(!collect || typeof x!=='function'||depth!==path.length-1||
          !/^@(?:boundThis|boundArg:\d{1,2})$/.test(step))fail('unsupported');
        if(pending.length>=160)fail('limit');
        pending.push({id,fn:x,step,positions});
      }
      else if(step.startsWith('@get:')) {
        const key=step.slice(5);
        if(blocked(key)||!/^[\w.-]{1,100}$/.test(key))fail('unsupported-field');
        if(Map.prototype.has.call(x,key))visit(Map.prototype.get.call(x,key),depth+1,positions);
      }
      else if(step==='@base') visit(Object.getPrototypeOf(x),depth+1,positions);
      else if(step[0]!=='@') {
        if(!/^[\w$./-]{1,100}$/.test(step))fail('unsupported-field');
        visit(own(x,step),depth+1,positions);
      }
      else {
        const each=(value,i)=>visit(value,depth+1,[...positions,i]);
        if (step==='@items') {
          if(!Array.isArray(x))fail('not-array');
          const n=own(x,'length');
          if (n>4096)fail('limit');
          for(let i=0;i<n;i++) {
            if (Object.hasOwn(x,i)) each(own(x,i),i);
            else charge();
          }
        } else if (step==='@props') {
          if (![null,Object.prototype].includes(Object.getPrototypeOf(x)))fail('not-record');
          const keys=Object.keys(x);
          if(keys.length>4096)fail('limit');
          keys.forEach((k,i)=>each(own(x,k),i));
        } else {
          const fn=step==='@set'?Set.prototype.values:step==='@keys'?Map.prototype.keys:
            step==='@values'?Map.prototype.values:null;
          if(!fn)fail('unsupported');
          let i=0;
          for (const value of fn.call(x)) each(value,i++);
        }
      }
      visited.delete(x);
    }
    try {
      if(!Array.isArray(path)||!path.length||path.length>16||typeof anchor!=='string')fail('invalid-path');
      if(performance.now()>=deadline)fail('limit');
      const origin=anchor==='window'?globalThis:anchor.startsWith('element:')?
        document.getElementById(anchor.slice(8)):own(anchors,anchor);
      if(!object(origin))fail('unavailable-anchor');
      visit(origin,0,[]);
      if(performance.now()>=deadline)fail('limit');
    } catch {
      pending.length=before;
      problem??='unreadable';
    }
    rows.push({id,problem,visits,matches:problem?[]:matches});
  }
  const report={alive:values.map(object),rows,elapsedMs:performance.now()-start};
  return collect?{report,pending,values}:report;
}

export function reconcile(observed,facts) {
  const targets=facts.filter(f=>f.role==='retired'),peers=facts.filter(f=>f.role==='companion');
  assert.equal(targets.length,3);assert.equal(peers.length,1);
  assert(targets.every(f=>f.ended) && peers.every(f=>f.alive && !f.ended));
  const scored=[...targets,...peers];
  assert.equal(new Set(scored.map(x=>x.slot)).size,4);
  return observed.rows.map(({id,problem,visits,matches})=>{
    const states=scored.map(({slot,phase,role,alive})=>{
      const match=matches.find(m=>m.slot===slot);
      const status=observed.alive[slot]!==alive?'observation-mismatch':
        !alive?'collected':problem?'inconclusive':match?'identity-match':'not-in-path';
      return {phase,role,status,positions:status==='identity-match'?match.positions:undefined};
    });
    return {id,problem,visits,states};
  });
}
