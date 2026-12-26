// Diagnostic only. Replay rejected requests from the prior release verbatim.
// No answer, patch, threshold or score files are modified.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {directory,read,save,digest,root} from '../../toolbox/lib.mjs';
import {execute} from '../../tools/ownership.mjs';

const base=join(root,'runs/joint'),out=directory(base,'prior-paths-'),rows=[];
console.log(out);
for(const i of [1,2]){
  const file=join(import.meta.dirname,'../ownership/w'+i+'-results.json');
  const [study]=read(file).studies;
  const config=join(base,'R'+i,'public/project.json');
  for(const {arm,round,evidence} of study.records){
    const check=evidence.check;
    if(arm!=='C'||check?.status!=='unavailable')continue;
    const id=study.id+'-'+round;
    const input=join(out,id+'.json');
    save(input,check.selection);
    const result=await execute(['--mode','check','--config',config,'--selection',input,'--output',join(out,id)]);
    assert.equal(result.status,'completed',result.error);
    assert.equal(read(join(result.session,'session.json')).project.scriptHash,study.controls.old.script);
    assert.equal(result.checks.length,check.selection.paths.length);
    const checks=result.checks.map(({id,problem,visits,states})=>({id,problem,visits,states:states.map(s=>s.status)}));
    assert(checks.reduce((sum,c)=>sum+c.visits,0)<=10000);
    rows.push({id,original:digest(file),receipt:result.sessionSha256,ms:result.elapsedMs,checks});
    console.log(id,checks.map(c=>c.problem??'ok').join(' '));
  }
}
save(join(out,'summary.json'),{scored:false,rows});
