import {comparePredictions} from '../../tools/contrast.mjs';

export const guide='先用一次 contrast {claims:["初稿解释","另一种合理解释"],test:"可观察的是非问题",predictions:["yes","no"]} 封存反证计划，再取材。每个预测用 yes、no 或 either（两者都允许）。两种解释需能导致不同的修复或不修复。想想即便首选对象已释放，还有什么能单独存活。先选能区分解释的最小检查。此步计一次读取，计划计入两稿共 12 KiB。终稿另写 observed:"yes"、"no" 或 "unknown"，note 写实际依据、排除了哪种解释、仍未排除什么及对修复的影响。证据不足用 unknown。\n';

export function validate(rows,locked,op,a,raw,initialBytes,limit){
  const plan=rows.find(r=>r.op==='contrast');
  if(!locked)return op==='contrast'?'Lock first':null;
  if(op==='contrast'){
    if(plan)return 'Predictions already sealed';
    try{comparePredictions(a);}catch(e){return e.message;}
  }else if(!plan)return 'Seal contrast before taking evidence';
  if(op==='submit'&&!['yes','no','unknown'].includes(a.observed))return 'Expected observed yes/no/unknown';
  if(['contrast','submit'].includes(op)&&initialBytes+(plan?.input??0)+Buffer.byteLength(raw)>limit)
    return 'Predictions and both drafts exceed the combined limit';
}

export function forecast(plan){
  const {distinguishes,outcomes}=comparePredictions(plan);
  return JSON.stringify({distinguishes,rejectedIfObserved:outcomes,
    reminder:distinguishes?'未被排除不等于查实。核对同一操作、同伴和结束条件。':'两种预测无法区分。另找证据，保留未排除的解释。'});
}
