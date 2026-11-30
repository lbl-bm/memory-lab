import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReceipt} from '../src/terminal-receipts.mjs';
import {providerHash} from '../src/terminal-provider.mjs';
function sample(){
  const epoch='12345678-1234-4123-8123-123456789012',key='c2345678-1234-4123-8123-123456789012',operation='b2345678-1234-4123-8123-123456789012',build='a'.repeat(64),origin='http://127.0.0.1:4300';
  const phases=['baseline','back','back','back','followup'],points=phases.map((phase,i)=>({phase,cycle:Math.min(i,3),epochId:epoch,sha256:String(i).repeat(64)}));
  const s={identity:{epochId:epoch},points,rootIds:[1],terminalSource:{provider:providerHash,origin,build}};
  const b={version:1,epoch,build,provider:providerHash,origin,operation,scope:2,key,receiver:3,points:points.map(p=>[p.phase,p.cycle,p.sha256]),journal:[]};
  for(const [i,kind] of ['armed','request','completion','settled','settled','settled'].entries()){
    const at=[1,1,1,2,3,4][i],value=i===1?'abort':i===2?{native:{operation:'abort',before:false,after:true},retirementGranted:true}:
      {held:[{name:key,mode:i===0?'shared':'exclusive',clientId:'one-browser-client'}],pending:[]};
    b.journal.push({seq:i,kind,at,snapshot:points[at].sha256,operation,scope:2,receiver:3,value});
  }
  return [s,b];
}
test('native completion and a per-scope exclusive fence bind to all checkpoints',()=>{const [s,b]=sample();assert.equal(validateReceipt(s,b),null);
  b.journal[2].value.native={after:true,before:false,operation:'abort'};assert.equal(validateReceipt(s,b),null);});
test('pending demand and another active lease keep scope unretired',()=>{const [s,b]=sample();
  b.journal[5].value.pending.push({name:b.key,mode:'shared',clientId:'requester'});assert.equal(validateReceipt(s,b),'subsequent-demand-observed');
  b.journal[2].value.retirementGranted=false;assert.equal(validateReceipt(s,b),'exclusive-retirement-not-granted');});
test('missing, duplicated, reordered and cross-session records are rejected',()=>{
  for(const kind of ['missing','duplicate','order','epoch','digest','receiver','extra','truncated']){
    const [s,b]=sample();if(kind==='missing')b.journal.pop();if(kind==='duplicate')b.journal.push(b.journal[2]);
    if(kind==='order')b.journal.reverse();if(kind==='epoch')b.epoch=b.key;if(kind==='digest')s.points[3].sha256='f'.repeat(64);
    if(kind==='receiver')b.journal[1].receiver++;if(kind==='extra')b.target=10;if(kind==='truncated')b.journal[4].value.truncated=true;
    assert.throws(()=>validateReceipt(s,b),undefined,kind);
  }
});
test('incomplete native close and unverified producer cannot authorize a terminal use',()=>{
  const [s,b]=sample();b.journal[2].value.native.before=true;assert.throws(()=>validateReceipt(s,b),/completion/);
  delete s.terminalSource;assert.throws(()=>validateReceipt(s,b),/source/);
});
