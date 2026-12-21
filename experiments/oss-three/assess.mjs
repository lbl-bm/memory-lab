import {join} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {base,ticket} from './lib.mjs';
import {read,save,digest} from '../../toolbox/lib.mjs';
import {historyFacts} from './judge.mjs';
import {build} from './build.mjs';
import {run} from './run.mjs';

const parent=join(base,'assess');
mkdirSync(parent,{recursive:true});
async function trial(label,arm,sub) {
  const dir=join(parent,label);
  mkdirSync(dir);
  const result={label,arm};
  try{
    if(sub){
      if(!sub.within){result.status='over-budget';return;}
      if(!sub.answer.edits.length){result.status='abstained';return;}
      result.status='build-or-literal-failed';
      const b=build(arm,sub.answer.edits);
      result.buildMs=b.ms;
      assert.notEqual(b.hashes.js,read(join(base,'before/receipt.json')).hashes.js);
    }
    result.status='run-failed';
    const {r,receipt}=await run({kind:'judge',arm,parent:dir});
    Object.assign(result,{status:receipt.ok?'observed':'run-failed',ms:receipt.elapsedMs,receipt:receipt.sha,
      history:historyFacts.slice(),retired:r.facts?.filter(f=>f.role==='retired').map(f=>f.alive),
      peer:receipt.summary?.peerAlive,reopen:r.reopen,strict:receipt.strict,script:receipt.hash,
      baseline:r.baselineHash,console:receipt.errors,temporaryProfileRemoved:r.temporaryProfileRemoved});
    if(!sub||!receipt.ok)return;
    const ref=read(join(parent,'official','score.json'));
    result.preserved=r.baselineHash===ref.baseline && JSON.stringify(result.history)===JSON.stringify(ref.history)
      && result.peer===true && r.peer==='checked' && r.reopen==='checked';
    result.status=!result.preserved?'business-failed':
      result.retired.length===3 && result.retired.every(x=>x===false)?'released':'retained';
  }catch(e){
    result.error=String(e.message).slice(0,380);
  }finally{
    save(join(dir,'score.json'),result);
    console.log(label,result.status,result.retired,result.preserved,result.ms);
  }
}

if(process.argv[2]==='controls'){
  await trial('old','before');
  await trial('official','fixed');
} else {
  const index=read(join(base,'grade/index.json'));
  for(const [label,{id,sha}] of Object.entries(index)){
    if(existsSync(join(parent,label)))continue;
    const file=join(ticket(id),'answer.json');
    assert.equal(digest(file),sha);
    await trial(label,'patch-'+label,read(file));
  }
}
