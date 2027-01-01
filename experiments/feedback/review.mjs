import assert from 'node:assert/strict';
import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {read,save,digest} from '../../toolbox/lib.mjs';
import {verify,describe,verdict} from '../../tools/verify-repair.mjs';
import {compare,verifySession} from '../../toolbox/review.mjs';

export function guide(arm){
  const common='新增 verify {selection:{opened,peer,...},anchor?,peerAnchor?,edits?} 限一次。selection 是一组 trace 选择条件，不含 also、link。锚点格式 {selector:"CSS",index:0,read:"node"或"value"或"textContent",field:["从所选对象到DOM元素或值的自有字段"]}。多个元素才需 index。anchor 可加 filter:"字段名" 用每轮界面值筛选，对应 field 必须是 witness 拼此字段。缺锚点则身份未证。默认试初稿 edits，可传替换 edits，空数组只观察旧版。用公开操作分别采集原版、补丁版的三代存活、路径、同伴和重开，约需几十秒。新提交的 edits 占 12 KiB 合计额度，复用初稿不重复计费。不会自动应用到终稿。';
  return common+(arm==='B'?'可自行取舍。\n':
    '按节点验收。先核对业务动作、具体实例和同伴，再验实际持有路径。交卷前用 verify 实跑一次，优先保留至少两次读取给验证及纠错。按 gaps 针对缺口修正一次，补丁仍有残留时读 after.paths 查持有者。终稿 note 分报定位、补丁、尚未验证项。确无可用选择时在终稿 skipVerify 写明原因，不能宣称验证通过。\n');
}

export function fee(a){
  return a.edits?.length?Buffer.byteLength(JSON.stringify(a.edits)):0;
}
export function gate(arm,op,a,rows,initialBytes,raw,limit){
  const run=rows.find(r=>r.op==='verify');
  if(op==='verify'){
    if(run)return 'Already attempted';
    if(arm==='A'||!initialBytes)return 'Unavailable command';
    if(initialBytes+fee(a)>=limit)return 'Edits exceed the combined limit';
  }
  if(op==='submit'){
    if(arm==='C'&&!run&&!(typeof a.skipVerify==='string'&&a.skipVerify.trim()))return 'Run verify once or state why unavailable in skipVerify';
    if(initialBytes+Buffer.byteLength(raw)+(run?.input??0)>limit)return 'Combined submission limit exceeded';
  }
}
export async function review(base,folder,initial,arm,a,chrome){
  const d=join(folder,'verify');
  mkdirSync(d);
  let result;
  try{
    const {selection,anchor,peerAnchor,edits=read(initial).answer.edits}=a;
    const out=await verify({config:join(base,'public/project.json'),output:join(d,'trial'),
      selection,anchor,peerAnchor,edits,chrome});
    result={before:out.before,after:out.after,stage:out.sessions.map(s=>s.stage)};
    if(arm==='C')Object.assign(result,{diagnosis:out.diagnosis,repair:out.repair,gaps:out.gaps,next:out.next});
    if(!out.before||edits.length&&!out.after)result.error=out.gaps[0];
  }catch{result={error:'Invalid declaration or input'};}
  save(join(d,'result.json'),result);
  return result;
}

export function inspectTrial(folder){
  const d=join(folder,'verify/trial'),file=join(d,'result.json');
  if(!existsSync(file))return {status:'invalid'};
  const r=read(file),obs=read(join(d,'observations.json'));
  const {edits,...spec}=read(join(d,'request.json'));
  const runs=r.sessions.map(({file,sha},i)=>{
    const dir=join(d,file);
    assert.equal(digest(join(dir,'session.json')),sha);
    if(!obs[i])return null;
    const v=verifySession(dir);
    assert.deepEqual(JSON.parse(JSON.stringify(describe(v,obs[i].rounds,obs[i].witness))),i?r.after:r.before);
    return v;
  });
  if(r.before&&(!edits.length||r.after)){
    const result=verdict(r.before,r.after,r.after&&compare(...runs));
    for(const k of Object.keys(result))assert.deepEqual(result[k],r[k]);
  }
  return {spec,sha:r.sessions[0]?.sha,script:runs[0]?.project.scriptHash,
    sessions:r.sessions.map(t=>t.sha),status:r.before?'observed':'incomplete',gaps:r.gaps,
    diagnosis:r.diagnosis,repair:r.repair,before:r.before?.retained,after:r.after?.retained,
    paths:r.before?.paths.map(p=>p.status),exit:r.before?.exit,target:r.before?.target,peer:r.before?.peer};
}
