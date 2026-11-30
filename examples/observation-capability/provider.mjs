import {randomUUID} from 'node:crypto';
import {approvedSource,capabilityVersion,unavailable} from '../../src/observation-capability.mjs';
import {installLedger} from './ledger.mjs';

export async function closedProvider({page,context,html,scripts,url,urls,enabled,build,run}){
  const token=randomUUID(),source=enabled&&approvedSource(html,scripts);
  let fault=source?null:enabled?'unreviewed-writer-scope':'probe-disabled';
  const delivered=new Set(),writerWork={writes:0,owners:0};
  const reject=reason=>{fault??=reason;};
  page.on('frameattached',()=>reject('additional-realm'));
  page.on('worker',()=>reject('additional-worker'));
  context.on('page',()=>reject('additional-page'));
  if(source)await page.addInitScript(installLedger,token);
  function delivery(req){
    const at=req.url(),kind=req.resourceType();
    if(!['document','script'].includes(kind))return;
    if(![url,...urls].includes(at)||delivered.has(at)||req.frame()!==page.mainFrame())reject('unexpected-author-delivery');
    delivered.add(at);
  }
  function reason(){
    return fault??(page.url()!==url||page.frames().length!==1||![url,...urls].every(u=>delivered.has(u))?'unverified-author-delivery':null);
  }
  return {delivery,reason,header(binding){return {version:capabilityVersion,source:source||null,profile:'fresh-closed-single-document',build,run,route:url,
    epoch:binding.epoch,target:binding.target,isolate:binding.isolate,token,writerWork:{...writerWork},reason:reason()};},
    async inspect(cdp,owner,expression,group){
      const fail=reason();if(fail)return {ok:false,owner,reason:fail};
      const marker=JSON.stringify(randomUUID()),fn='globalThis['+JSON.stringify(token)+']';
      const stats=cdp.work.census??={checks:0,calls:0,responseRows:0,requestBytes:0,responseBytes:0};
      stats.checks++;const fields=['calls','responseRows','requestBytes','responseBytes'],before=fields.map(k=>cdp.work[k]);
      try{
        // The returned handle is the exact node passed to census. The short-lived reply
        // mailbox holds primitives only; its nonce is consumed before any opaque query.
        const first=await cdp.send('Runtime.evaluate',{expression:fn+'?.(('+expression+'),'+marker+')',objectGroup:group,silent:true});
        const reply=await cdp.send('Runtime.evaluate',{expression:fn+'?.(null,'+marker+')',returnByValue:true,objectGroup:group,silent:true});
        if(!first.result?.objectId||first.exceptionDetails||reply.exceptionDetails)return {ok:false,owner,reason:unavailable};
        const desc=await cdp.send('DOM.describeNode',{objectId:first.result.objectId,depth:0});
        const value=reply.result?.value;
        if(value?.writerWork){writerWork.writes=Math.max(writerWork.writes,value.writerWork.writes);writerWork.owners=Math.max(writerWork.owners,value.writerWork.owners);}
        if(desc.node.backendNodeId!==owner)return {ok:false,owner,reason:'census-owner-changed'};
        return value?.ok===true?{ok:true,owner,token,keys:value.keys}:{ok:false,owner,reason:value?.reason??unavailable};
      }finally{fields.forEach((k,i)=>{stats[k]+=cdp.work[k]-before[i];});}
    }};
}
