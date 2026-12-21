import assert from 'node:assert/strict';
import {inspectPaths} from './paths.mjs';

// No callback is invoked or wrapped. All CDP handles are created after the
// original terminal weak read and released before the business reopen.
export async function inspectBindings(page,anchors,claims) {
  const cdp=await page.context().newCDPSession(page);
  const objectGroup='memory-lab-final-bindings';
  const begin=performance.now();
  try {
    const expression='('+inspectPaths.toString()+')({collect:true,claims:'+JSON.stringify(claims)+
      ',anchors:'+(anchors?'('+anchors.toString()+')()':'{}')+'})';
    const result=await cdp.send('Runtime.evaluate',{expression,objectGroup,silent:true});
    const objectId=result.result.objectId;
    assert(!result.exceptionDetails && objectId,'Cannot evaluate trusted scenario anchors');
    async function call(fn,args=[],byValue=true) {
      const v=await cdp.send('Runtime.callFunctionOn',{objectId,objectGroup,arguments:args,
        functionDeclaration:fn.toString(),returnByValue:byValue,silent:true});
      assert(!v.exceptionDetails,'Terminal read failed');
      return byValue?v.result.value:v.result.objectId;
    }
    const {report,pending}=await call(function(){return {report:this.report,
      pending:this.pending.map(({id,step,positions})=>({id,step,positions}))};});
    const list=await call(function(){return this.pending.map(p=>p.fn);},[],false);
    const props=async id=>cdp.send('Runtime.getProperties',{objectId:id,ownProperties:true});
    const funcs=(await props(list)).result;
    assert(pending.length<=160);
    for(const [index,task] of pending.entries()) {
      const row=report.rows.find(r=>r.id===task.id);
      if(row.problem)continue;
      try {
        const ref=funcs.find(p=>p.name===String(index))?.value;
        assert(ref?.type==='function' && ref.objectId);
        const {internalProperties:info}=await props(ref.objectId);
        const internal=name=>info?.find(p=>p.name===name)?.value;
        if(!internal('[[TargetFunction]]')) {
          // A non-bound function does not carry these slots. Without an
          // observed bound function we cannot verify this runtime's support.
          if(!internal('[[FunctionLocation]]')) throw Error('Unknown function');
          continue;
        }
        row.bindings=(row.bindings??0)+1;
        const receiver=task.step==='@boundThis';
        const target=internal(receiver?'[[BoundThis]]':'[[BoundArgs]]');
        assert(target,'Missing internal slot');
        if(!target.objectId) {assert(receiver);continue;}
        const n=receiver?-1:Number(task.step.split(':')[1]);
        const slot=await call(function(v,i){
          const candidate=i<0?v:Object.getOwnPropertyDescriptor(v,i)?.value;
          return candidate==null?-1:this.values.indexOf(candidate);
        },[{objectId:target.objectId},{value:n}]);
        if(slot>=0&&!row.matches.some(m=>m.slot===slot))row.matches.push({slot,positions:task.positions});
      } catch {
        row.problem='unresolved-internal-slot';row.matches=[];
      }
    }
    for (const row of report.rows) {
      if (!row.problem && pending.some(p=>p.id===row.id) && !row.bindings) row.problem='no-bound-slot-evidence';
    }
    report.elapsedMs=performance.now()-begin;
    return report;
  } finally {
    try {await cdp.send('Runtime.releaseObjectGroup',{objectGroup});} finally {await cdp.detach();}
  }
}
