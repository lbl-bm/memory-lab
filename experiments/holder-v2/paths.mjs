import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inside,digest} from '../../toolbox/lib.mjs';
import {hash} from '../../src/config.mjs';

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
  const values=refs.map(ref=>ref.deref());
  const pending=[];
  const rows=[];
  const object=x=>x!==null && (typeof x==='object'||typeof x==='function');
  const own=(obj,key)=>{
    const d=Object.getOwnPropertyDescriptor(obj,key);
    if (!d) throw Error('missing-field');
    if (!('value' in d)) throw Error('accessor');
    return d.value;
  };
  const start=performance.now();
  let shared=10000;
  for(const {id,anchor,path} of claims) {
    const matches=[],visited=new Set();
    let visits=0,problem=null;
    function visit(x,depth,positions) {
      if(--shared<0 || ++visits>4096 || performance.now()-start>100) throw Error('limit');
      if (!object(x)) {
        if (depth<path.length && x!=null) throw Error('unexpected-value');
        return;
      }
      if (visited.has(x)) throw Error('cycle');
      if (depth===path.length) {
        const slot=values.indexOf(x);
        if(slot>=0 && !matches.some(m=>m.slot===slot)) matches.push({slot,positions});
        return;
      }
      const step=path[depth];
      visited.add(x);
      if(step.startsWith('@bound')) {
        if(!collect || typeof x!=='function')throw Error('unsupported');
        if(pending.length>=160)throw Error('limit');
        pending.push({id,fn:x,step,positions});
      }
      else if(step.startsWith('@get:')) {
        const key=step.slice(5);
        if(Map.prototype.has.call(x,key))visit(Map.prototype.get.call(x,key),depth+1,positions);
      }
      else if(step==='@base') visit(Object.getPrototypeOf(x),depth+1,positions);
      else if(step[0]!=='@') visit(own(x,step),depth+1,positions);
      else {
        const each=(value,i)=>visit(value,depth+1,[...positions,i]);
        if (step==='@items') {
          if(!Array.isArray(x)) throw Error('not-array');
          const n=own(x,'length');
          if (n>4096) throw Error('limit');
          for(let i=0;i<n;i++) {
            if (Object.hasOwn(x,i)) each(own(x,i),i);
          }
        } else if (step==='@props') {
          if (![null,Object.prototype].includes(Object.getPrototypeOf(x))) throw Error('not-record');
          const keys=Object.keys(x);
          if(keys.length>4096) throw Error('limit');
          keys.forEach((k,i)=>each(own(x,k),i));
        } else {
          const fn=step==='@set'?Set.prototype.values:step==='@keys'?Map.prototype.keys:
            step==='@values'?Map.prototype.values:null;
          if(!fn) throw Error('unsupported');
          let i=0;
          for (const value of fn.call(x)) each(value,i++);
        }
      }
      visited.delete(x);
    }
    try {
      const origin=anchor==='window'?globalThis:anchor.startsWith('element:')?
        document.getElementById(anchor.slice(8)):own(anchors,anchor);
      if(!object(origin)) throw Error('unavailable-anchor');
      visit(origin,0,[]);
    } catch(e) {
      problem=['missing-field','accessor','limit','cycle','unexpected-value','not-array','not-record',
        'unsupported','unavailable-anchor'].includes(e?.message)?e.message:'unreadable';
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
