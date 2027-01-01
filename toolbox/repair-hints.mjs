import {usable} from './mechanism.mjs';

const safe=s=>typeof s==='string'&&/^[\w$:-]{1,64}$/.test(s)?s:'对象';
const location=s=>s&&/^[\w./-]+$/.test(s.file)&&!s.file.startsWith('/')&&!s.file.includes('..')?
  s.file+':'+s.line:null;

function commonResponsibility(paths){
  const list=paths.map(p=>p.responsibility);
  if(!list.length||!list.every(Boolean))return;
  const {root,actors,target,level}=list[0];
  const key=entry=>JSON.stringify([entry.root,entry.actors,entry.target]);
  if(!list.every(s=>key(s)===key(list[0])))return;
  const joined=list.filter(p=>p.listener&&p.listener.callback===p.wrapper);
  return {root,actors,target,level,observed:paths.length,matchedListeners:joined.length,
    capture:joined.every(v=>v.listener.capture===joined[0].listener.capture)?joined[0]?.listener.capture:undefined};
}

export function includeCandidates(check,report,after){
  const leads=[];
  for(const c of report.discovery?.candidates??[]){
    const rows=c.slots.map(i=>report.heap?.paths[i]);
    if(rows.length!==3||!rows.every((r,i)=>r?.status==='observed-path'&&r.id===c.heapIds[i]&&
      usable(r.path)&&r.path.at(-1).id===r.id))continue;
    const responsibility=commonResponsibility(rows);
    leads.push({kind:'lead',subject:'exit-candidate',grade:'candidate',object:c.object,
      cycles:c.cycles,slots:c.slots,evidence:c.evidence,responsibility,
      depths:c.depths,history:c.history,array:c.array&&{indices:c.array.indices,append:c.array.append}});
  }
  if(leads.length){
    check.signals.push('exit-candidate-path');
    check.conclusion='观察到退出候选的残留强路径，释放要求待核验';
    check.generations.candidate={expectation:'candidate',positions:leads.length,
      cycles:[1,2,3],alive:leads.length*3};
  }
  // On a declared post-capture, a listener that still reaches the object
  // belongs with the residual references. Do not claim a patch cleared it.
  if(after&&report.lifetime?.target!=='retain'){
    const live=report.facts.filter(f=>f.role==='retired'&&f.ended&&f.alive);
    const rows=live.map(f=>report.heap?.paths[f.slot]);
    if(rows.every(r=>r?.status==='observed-path'&&usable(r.path))){
      const responsibility=commonResponsibility(rows);
      if(responsibility){
        check.explained=check.explained.filter(g=>g.subject!=='target');
        leads.push({kind:'residual',subject:'target',object:responsibility.target,responsibility,
          cycles:live.map(f=>Number(f.phase.split('-')[1])),slots:live.map(f=>f.slot)});
      }
    }
  }
  if(report.discovery?.limited||report.discovery?.untracked)check.gaps.push('limited-exit-observation');
  if(report.discovery?.arrayLimit)check.gaps.push('limited-array-observation');
  const combined=[...leads,...check.unexplained];
  check.omitted+=Math.max(0,combined.length-4);
  check.unexplained=combined.slice(0,4);
  return check;
}

function describe(g){
  const r=g.responsibility;
  const who=g.subject==='exit-candidate'?'退出候选':'目标';
  const intro=who+' '+safe(g.object)+'，'+g.cycles.length+' 代存活。';
  if(r){
    const first=r.actors[0];
    const chain=[r.root??'原生对象',first.event?safe(first.event)+' 监听器':'回调',
      ...r.actors.flatMap(a=>a.role==='emitter'&&a.event?[safe(a.owner),safe(a.event)+' 回调']:[safe(a.owner)]),
      safe(r.target)].join(' → ');
    const sites=r.actors.map(a=>{
      const site=location(a.registration),def=location(a.callback),cleanup=location(a.cleanup);
      const action=a.action==='remove-listener'?'按原函数身份与 capture 移除监听器':'退订回调，核对组件与子组件释放';
      return safe(a.owner)+' '+(site?'登记线索 '+site:def?'回调定义 '+def+'，登记点待查':'登记点待查')+
        (cleanup?'，清理线索 '+cleanup:'')+'。'+action+'。';
    });
    return {claim:g.grade==='candidate'?'candidate':'path',location:location(first.registration)??location(first.callback),
      text:intro+'强路径 '+chain+'。'+sites.join('')};
  }
  if(g.array)return {claim:'candidate',location:null,text:intro+'同一公开数组持有索引 '+g.array.indices.join('、')+
    ' 的对象。核对保留契约与取消时按身份移除的逻辑。'};
  if(g.depths)return {claim:'candidate',location:null,text:intro+'历史回调捕获深度依次为 '+g.depths.join('、')+
    '。检查旧回调的退订及替换。'};
  if(g.subject==='exit-candidate')return {claim:'candidate',location:null,text:intro+'发现跨代原生回调强路径，责任方待查。'};
  const point=location(g.registration)??location(g.definition);
  return {claim:g.kind==='alternative'?'path':'candidate',location:point,
    text:(g.kind==='alternative'?'另一条强路径':'相关引用线索')+'经 '+safe(g.holder?.name)+(point?'，位置 '+point:'')+'。'};
}

// The same short, value-free text is offered to the host and used by the
// observation journal. Do not serialize drafts, source snippets or page data.
export function renderCoverage(check,action){
  const hints=check.unexplained.map(describe);
  if(check.signals.includes('live-after-exit')&&!check.unexplained.some(g=>g.kind==='residual')){
    hints.push({claim:'retained',location:null,text:'声明需释放的对象仍有存活。请按代核对身份与释放要求。'});
  }
  const explained=check.explained.map(g=>safe(g.holder?.name)).join('、');
  const message=[check.title,'已解释的引用　'+(explained?'假设切断 '+explained+' 的主引用，尚未证明补丁已清理。':'没有已确认项。'),
    '尚未解释的引用　'+(hints.length?hints.map(h=>h.text).join('\n'):'暂无可报告项。'),
    '建议核验　'+action].join('\n');
  return {message,hints};
}
