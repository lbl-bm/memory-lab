const fmt=n=>n==null?'—':n.toFixed(4);
const rank=t=>t.rank?(t.tie[0]===t.tie[1]?String(t.rank):t.rank+' ['+t.tie.join('–')+']'):!t.present?'已释放':t.selected?'未排':'未选';
const ranks=v=>v.targets.map(rank).join(' / ');
const review=v=>v.metrics.nonTarget3+'/'+v.metrics.nonTarget10;
export function render(s){
 const l=['# R9 同一持有者成员更替实验','','默认排序继续采用 R4。R9 在完整轨迹中找回真实残留的接收对象，也给正常预留的接收对象相同的优先级。预热阶段的已有审查项全部保留。','',
 '## 按正目标及审查项计分','',
 '每次采集单列。历史原字节只计一次，前缀与完整轨迹单独计算。Hit 取显示名次，保守 Hit 和 MRR 取同分末位；漏检计零。负例审查包含所有可见对象，混合审查包含所有可见非目标对象。分母包括未选、路径未知、未命中与未产出目标。','',
 '| 采集 | 范围 | 方法 | 案例 / 正目标 | Hit@3 / @10 | 保守 Hit@3 / @10 | 保守 MRR | 纯负例审查 @3/@10 | 混合非目标审查 @3/@10 | 正目标入选 |','|---|---|---|---:|---|---|---:|---|---|---:|'];
 for(const [capture,scopes] of Object.entries(s.byCapture))for(const [key,label] of [['history','历史原字节'],['prefix','新增前缀'],['full','新增完整'],['heldoutFull','留出完整'],['allAtPrefix','历史+前缀'],['allAtFull','历史+完整']])for(const m of ['r4','r7','r8','r9']){
  const v=scopes[key][m];l.push('| '+[capture,label,m,v.cases+' / '+v.denominator,v.hit3+' / '+v.hit10,v.worstHit3+' / '+v.worstHit10,fmt(v.worstMRR),v.negativeCase3+' / '+v.negativeCase10,v.mixedNonTarget3+' / '+v.mixedNonTarget10,v.selectedPositive].join(' | ')+' |');}
 l.push('','## 实际淘汰与反例','',
 'Q 为逐帧执行回调的 FIFO。B 为 MessageChannel 驱动的环形记录表，新回调可以进入原来的物理槽位。B 族只在引擎冻结后评分。两族各有正常 FIFO、错误跳过首项、合法预留首项、转给另一 owner、固定大小持续换批、选择性残留、同一接收者重绑七个案例。先前 R8 的 A3、V3、V4 照原字节重放，E1、E2、E3 才是用原工作负载延长到第 17 步的独立复采。','',
 '| 采集 | 错误残留 / 正常预留 | 完整成员与响应轨迹相等 | 错误项名次 / 批次 | 正常项名次 / 批次 |','|---|---|---|---|---|');
 for(const r of s.matched)l.push('| '+[r.set,r.fault+' / '+r.normal,r.sameFullTrace?'是':'否',r.faultRank+' / '+r.faultCohorts,r.normalRank+' / '+r.normalCohorts].join(' | ')+' |');
 l.push('','每阶段实际成员和回调的 ID 经一致重命名后比对，同时核对成员位置和回调响应。不同案例的原始堆字节各自独立。正负约定只在独立评分端存在。该对照界定了同一观察模式辨别业务意图的能力。','',
 '| 案例（首采）| 首次真实离开步骤 | 后续离开数 | 前缀 / 末次数量 | 首标签末次主 / 副响应 | 首标签最终存活 |','|---|---:|---:|---|---|---|');
 for(const r of s.acquisition.sets[0].rows){
  const t=r.labels[0];l.push('| '+[r.id,r.firstRealDeparture??'未观测',r.leftAfterPrefix,r.prefixOccupancy+' / '+r.fullOccupancy,t.finalResponse+' / '+t.otherFinalResponse,t.fullPresent?'是':'否'].join(' | ')+' |');}
 l.push('','每次采集的 E1、E2 在第 11 步出现实际离开，到第 17 步原持有者已有七个成员离开；首项停止响应，在强制 GC 后的最终堆中消失。Q4、B4 中首项仍由独立 owner 正常调用，原 owner 的响应归零。B7 的原物理记录保持，绑定回调已更换。纯 FIFO 和换批后的基线表现单列在逐案表，追加观测本身造成的审查变化归属于对应方法的窗口差值。E3 仍会在两次堆观测之间选择性释放，最终持续响应的成员需要保留在正目标分母。','',
 '首采的 R8 原样本和独立延长复采逐项对应。复采与旧样本使用不同进程和快照字节。表中的审查数为所有非目标的前三 / 前十。','',
 '| 旧样本 → 延长复采 | 原字节 R8 | 复采前缀 R8 | 完整 R8 | 完整 R9 |','|---|---|---|---|---|');
 const old=s.sets.find(v=>v.name==='r8-primary'),short=s.sets.find(v=>v.name==='r9-primary'&&v.horizon==='prefix'),long=s.sets.find(v=>v.name==='r9-primary'&&v.horizon==='full');
 for(const r of short.rows.filter(r=>r.source)){
  const prior=old.rows.find(v=>v.id===r.source),end=long.rows.find(v=>v.id===r.id);
  l.push('| '+[r.source+' → '+r.id,review(prior.r8),review(r.r8),review(end.r8),review(end.r9)].join(' | ')+' |');
 }
 l.push('','## 资源与获取成本','',
 '| 采集 | 新案例数 | 两窗口共用的前置快照/案 | 追加快照/案 | 追加数据 MiB | 追加 GC、采集及哈希 ms | 追加评分取证 ms |','|---|---:|---:|---:|---:|---:|---:|');
 for(const c of s.acquisition.sets){const sum=f=>c.rows.reduce((n,r)=>n+r.acquisition[f],0);l.push('| '+[c.name,c.rows.length,7,5,(sum('extraBytes')/1024**2).toFixed(1),sum('extraGcSnapshotHashMs'),sum('extraOracleMs')].join(' | ')+' |');}
 l.push('','七个前缀检查点在完整轨迹中使用相同文件和摘要。第五步的静置复查在前缀中是 followup，在完整序列中是第六个 back，此处没有执行新的入队或淘汰。四个后续 back 对应业务步 8、11、14、17，最后再静置复查。另有一份两窗口共享的目标堆，只供评分方取初次挂载的身份。获取成本与排序耗时分别记录。','',
 '| 采集 | 范围 | 方法 | 入选对象 / 总上限 | 遗漏组 / 组内遗漏 | P50 / P95 ms | 最高 RSS MiB | 最多边槽 | 最多保存成员身份 |','|---|---|---|---|---|---|---:|---:|---:|');
 for(const [c,a] of Object.entries(s.byCapture))for(const k of ['prefix','full'])for(const m of ['r4','r8','r9']){const v=a[k][m];l.push('| '+[c,k,m,v.selected+' / '+v.sampleBudget,v.omittedGroups+' / '+v.omittedInGroups,v.wallMs.p50+' / '+v.wallMs.p95,(v.rssKiB.max/1024).toFixed(1),v.edgeWork.max,v.savedMemberIds.max].join(' | ')+' |');}
 l.push('','全量分片并行，每个分片内方法串行。单独计时在分片结束后执行，两个采集的三种方法顺序相反，单位为毫秒。','',
 '| 采集、案例 | 窗口 | R4 | R8 | R9 | R9 − R8 |','|---|---|---:|---:|---:|---:|');
 for(const r of s.serialLatency)l.push('| '+[r.name+' '+r.id,r.horizon,r.r4.ms,r.r8.ms,r.r9.ms,r.r9.ms-r.r8.ms].join(' | ')+' |');
 l.push('','## 全部逐案对照','',
 '标签按独立评分端原顺序。+ 为正目标，− 为正常标签。每行均显示全部标签及正例分母。括号给出并列区间。末两列为所有可见非目标条目。采样、证据缺失、完整名次及前后差值见 results.json。','',
 '| 集合 | 窗口 | 案例 | 标签 / 正目标 | R4 | R7 | R8 | R9 | R8 非目标 @3/@10 | R9 非目标 @3/@10 |','|---|---|---|---|---|---|---|---|---|---|');
 for(const set of s.sets)for(const r of set.rows){if(r.status!=='paired'){l.push('| '+[set.name,set.horizon,r.id,r.status,'','','','','',''].join(' | ')+' |');continue;}
  l.push('| '+[set.name,set.horizon,r.id,r.positive.map(v=>v?'+':'−').join(' ')+' / '+r.r4.metrics.positive,ranks(r.r4),ranks(r.r7),ranks(r.r8),ranks(r.r9),review(r.r8),review(r.r9)].join(' | ')+' |');}
 l.push('','## 结论与可验边界','',
 '成员消失仅对该持有者及已采的时间点成立。快照间离开又回来的成员、未序列化的原始值或空槽、未采样对象、其他不受支持的路径及未声明的 owner 均未被充分观测。对命中仅报告持续保留线索，异常判定均为 unknown。漏判和审查量完整保留，R4 继续作为默认版本。','',
 '可独立检验的后续方向，是在诉求相同的正常预留与错误残留中，通过公开消费者接口撤销预留，记录撤销完成后该接收者是否仍被调用，并保留一个仍有第二位合法消费者的对照。它提供关于服务需求是否仍存在的独立量，本次实验没有采集此结果。');
 return l.join('\n')+'\n';
}
