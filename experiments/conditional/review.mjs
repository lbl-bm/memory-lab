import {gate as baseline,guide as menu} from '../feedback/review.mjs';
import {inspectReceipt} from '../../toolbox/review.mjs';
import {parse,read} from '../../toolbox/lib.mjs';
import {project} from '../../toolbox/run.mjs';
export {fee,review,inspectTrial} from '../feedback/review.mjs';

// Evidence is supplied by the tool, never accepted from a draft or an edit.
// The old no-session call signature is kept for auditing sealed study logs.
export function signals(draft,check){
  if(check)return check.signals;
  const flags=[];
  if(draft.risk.identity.trim())flags.push('identity');
  if(draft.risk.paths.trim()||draft.top.length>1)flags.push('paths');
  if(draft.decision==='unknown'||draft.decision==='fault'&&!draft.edits.length)flags.push('uncertain');
  return flags;
}
const escalation=a=>['identity','paths'].includes(a?.kind)&&typeof a.why==='string'&&!!a.why.trim();

export function guide(arm,draft,check){
  if(arm!=='C')return menu(arm);
  if(check)return JSON.stringify(check)+'\n未试跑或修改后的补丁不得声称已验证。';
  const why=signals(draft);
  const action=why.length?
    '触发验证 '+why.join('、')+'。优先用一次 verify 核对实际操作对象、活跃同伴和初稿补丁，避免重复采集。若 after.retained>0，读 after.paths 找残留再修一次。只有无法选取才可在终稿 skipVerify 说明原因。':
    '初稿无未决风险，直接复查源码并交卷，不采集。只有复查新发现目标或竞争路径疑点，才可在 verify 顶层加 escalate:{kind:"identity"或"paths",why:"具体新证据"} 升级。';
  return action+'未试跑或修改后的补丁不得声称已验证。\n'+menu('B').replace('可自行取舍。','');
}

export function gate(arm,op,a,rows,initialBytes,raw,limit,check){
  if(!check&&op==='lock'&&['identity','paths'].some(k=>typeof a.risk?.[k]!=='string'))
    return '初稿需要 risk:{identity:"具体对象疑点或空串",paths:"尚不能排除的持有路径或空串"}';
  const draft=rows.find(r=>r.op==='lock')?.a;
  if(arm!=='C'||!draft)return baseline(arm,op,a,rows,initialBytes,raw,limit);
  const hot=signals(draft,check).length>0;
  if(!hot&&!check?.extra.length&&['mem','services','trace','check','verify'].includes(op)){
    if(op!=='verify'||!escalation(a.escalate))return 'No trigger. Review source or escalate verify with new evidence.';
  }
  return baseline(hot?'C':'B',op,a,rows,initialBytes,raw,limit);
}

export function routing(arm,draft,log,check){
  const trial=log.find(r=>r.op==='verify');
  const why=signals(draft,check);
  return {risk:draft.risk,signals:why,escalation:arm==='C'&&!why.length?trial?.a.escalate:undefined};
}

// Current C intake. Reuse the same independently computed decision when
// showing the guide, authorizing the trial and recording its reason.
export function reviewTicket(session,draft={},sourceRoot){
  const {repairCoverage:check}=inspectReceipt(session,{draft,sourceRoot});
  return {check,guide:guide('C',draft,check),
    gate:(...args)=>gate('C',...args,check),routing:log=>routing('C',draft,log,check)};
}

if(process.argv[1]===import.meta.filename){
  const {session,draft,config}=parse(process.argv.slice(2),['session','draft','config']);
  const input=draft?read(draft):{};
  console.log(reviewTicket(session,input.answer??input,config&&project(config).app?.root).guide);
}
