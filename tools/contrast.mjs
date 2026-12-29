// A local decision aid. It never opens an app or infers evidence from a project name.
import {readFileSync} from 'node:fs';

const present=s=>typeof s==='string'&&s.trim().length>0;
export function comparePredictions(plan,observed='unknown'){
  const {claims,predictions,test}=plan??{};
  if(!present(test)||![claims,predictions].every(x=>Array.isArray(x)&&x.length===2)||
    !claims.every(present)||claims[0].trim()===claims[1].trim()||
    !predictions.every(x=>['yes','no','either'].includes(x))||
    !['yes','no','unknown'].includes(observed))throw Error('Expected two different claims, one yes/no test and two predictions');
  const outcomes={};
  for(const result of ['yes','no']){
    outcomes[result]=predictions.flatMap((p,i)=>p==='either'||p===result?[]:[i+1]);
  }
  const distinguishes=Object.values(outcomes).some(ids=>ids.length===1);
  const rejected=outcomes[observed]??[];
  return {distinguishes,outcomes,rejected,unresolved:[1,2].filter(i=>!rejected.includes(i)),
    status:observed==='unknown'?'unmeasured':rejected.length===2?'neither-explains':rejected.length===1?'one-refuted':'inconclusive'};
}
if(process.argv[1]===import.meta.filename){
  const {observed,...plan}=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''));
  console.log(JSON.stringify(comparePredictions(plan,observed)));
}
