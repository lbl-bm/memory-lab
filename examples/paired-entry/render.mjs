const num=(x,d=3)=>x==null?'—':Number(x).toFixed(d);
const label={r4:'R4 单臂',r11:'R11 配对',cold:'R12 冷启动',shared:'R12 共享验证消融'};
const state=(r,k)=>r.methods[k]?.targets?.filter(t=>t.positive).map(t=>t.rank?String(t.rank)+(t.tie[0]!==t.tie[1]?' ['+t.tie.join('–')+']':''):'—').join('/')||'无正目标';
const rows=(hs,vs)=>['| '+hs.join(' | ')+' |','| '+hs.map(()=> '---').join(' | ')+' |',...vs.map(v=>'| '+v.join(' | ')+' |')].join('\n');
export function render(d){
 const lines=['# R12 配对候选入口实验','',
 '保留 R4 默认 '+d.refs.r4.slice(0,7)+'。新实验只在可支付配对取证成本时交换候选名额，排分沿用冻结的 R11 规则。'+(Object.values(d.gates).every(g=>g.passed)?'新采集通过了冻结门槛。':'本次采集未通过冷启动质量门槛。'),'',
 '## 同字节结果','',
 '下面按一次采集的预注册分母报告，A、B 为独立浏览器采集。历史轨迹沿用原始字节。同分按末位计，未命中或无效配对的倒数名次计 0。审查量为前 3／前 10 的全部正常或混合非目标条数。',''];
 const head=['批次','范围','方法','对象入选／正目标','保守 Hit@3／@10','保守 MRR','正常审查 3／10','混合非目标 3／10','展开的非目标路径／接收对象'];
 const metrics=[];
 for(const rep of ['a','b'])for(const k of ['history','r11','chart','native','new','all'])for(const m of ['r4','r11','cold','shared']){
  if(k==='history'&&m!=='r4')continue;
  const v=d.summary[rep][k][m],e=v.expanded;
  metrics.push([rep.toUpperCase(),{history:'R3–R10 原字节',r11:'R11 已知回归',chart:'新增 Chart.js',native:'新增原生工具栏',new:'新增合计',all:'固定全集'}[k],
   k==='history'?'三个无配对 CLI':label[m],v.selectedPositive+'/'+v.planned,v.conservative3+'/'+v.conservative10,num(v.conservativeMRR),
   v.normal3+'/'+v.normal10,v.mixed3+'/'+v.mixed10,k==='history'?'无配对输入':e.nonTargetPaths+'/'+e.nonTargetReceivers+'（可展开 '+e.comparedWindows+'/'+v.windows+'）']);
 }
 lines.push(rows(head,metrics),'',
 'R3–R10 的 '+d.controls.singleHistoryExact+'/'+d.controls.historyPlanned+' 个无配对窗口给出了相同的证据 JSON（剔除耗时及内存）和逐字节相同的 Markdown。重放的 '+d.controls.priorR4RankAndSelectionReplayed+'/'+d.controls.priorWindows+' 个旧窗口再现了已发布 R4 的候选和排名。R11 的既有开发、原留出和确认样例在本轮全部计为回归。','',
 '## 入选与最终排序','',
 '冻结引擎 '+d.refs.r12+'。配对身份、构建、公共动作完成、作用域及 R11 支持的路径须通过验证。R12 最多补一个此前未采到的接收对象，按既有族顺序交换一个族的至多两个对象，保留已有成对证据对象，保持样本数。另一席如需填补，使用原有合格族的正常取样顺序。所有补入对象仍须经过同一 R11 判分。','');
 for(const rep of ['a','b']){
  const c=d.changes[rep],s=d.summary[rep];
  lines.push('- '+rep.toUpperCase()+' 批的已知回归中，共享验证使 '+c.r11.r11ToShared.firstTimeSelected.length+' 个目标首次入选，保守前三新增 '+c.r11.r11ToShared.newTop3.length+' 个。独立新例首次入选 '+c.new.r11ToShared.firstTimeSelected.length+' 个，前三新增 '+c.new.r11ToShared.newTop3.length+' 个。共享消融的全部被挤出旧对象为 '+c.all.r11ToShared.displacedObjects.length+' 个，其中旧已排名对象 '+c.all.r11ToShared.displacedObjects.filter(x=>x.oldRank).length+' 个，正目标 '+c.all.r11ToShared.displacedObjects.filter(x=>x.positive).length+' 个。');
  lines.push('- '+rep.toUpperCase()+' 批的冷启动与 R4 同排名。相较带配对的 R11，旧目标前三损失 '+c.r11.r11ToCold.lostTop3.map(x=>x.key.split('/').at(-1)).join('、')+'。冷启动在 '+s.r11.cold.expanded.withheldPairedWindows+'/'+s.r11.cold.windows+' 个旧配对与 '+s.new.cold.expanded.withheldPairedWindows+'/'+s.new.cold.windows+' 个新配对窗口均没有可展开的验证结果。缺少诊断输出没有折算为审查节约。');
 }
 lines.push('','## 每个新用例和已知配对用例','',
 '每格列出真实名次，— 表示该目标未入榜，正常例始终计入审查。预算原因以及每个目标在四个方法中的状态、并列范围、被挤出的本地对象 ID、所有额外诊断和每项差值均保存在机器结果的 cases 与 changes 中。','');
 const cases=d.cases.filter(r=>r.kind!=='history');
 lines.push(rows(['批次／用例','正目标数','R4','R11','R12 冷','共享验证','共享入选正目标','正常及混合审查 3／10','共享判据或缺口'],cases.map(r=>{
  const m=r.methods.shared??{},t=m.targets?.filter(t=>t.positive)??[],diff=m.metrics??{};
  const why=t.length?t.map(x=>x.stage).join(' / '):m.paired?.reason??m.paired?.decisions?.map(v=>v.reason??v.status).join(' / ')??'';
  return [r.capture.toUpperCase()+'／'+r.id,r.positive.filter(Boolean).length,state(r,'r4'),state(r,'r11'),state(r,'cold'),state(r,'shared'),
   t.filter(t=>t.selected).length,(diff.negative3+diff.mixed3)+'/'+(diff.negative10+diff.mixed10),why||'无合格接收对象'];
 })), '',
 '## 公开行为和证据边界','',
 'Chart.js 4.5.1 的终止关闭用例模拟应用漏调公开 destroy()。主图和兄弟图均执行了真实数据更新并取像素，复挂用例在同一张画布上找回同一图表实例后再次绘制。Chart.getChart 接收实际画布引用，数字登记键只在各进程的外部判分中使用。记录含源码摘要、具体事件和阶段，不作跨进程对象 ID 比对。',
 '',
 'C1 的主画布在 ready 记录到 '+d.publicAudit.a.find(c=>c.id==='C1').arms.usual.readyRegistrations['#primary-canvas'].length+' 种监听登记，普通臂在 followup 仍有 '+d.publicAudit.a.find(c=>c.id==='C1').arms.usual.followupRegistrations['#primary-canvas'].length+' 项，destroy 臂剩 '+d.publicAudit.a.find(c=>c.id==='C1').arms.reference.followupRegistrations['#primary-canvas'].length+' 项。冻结的处理器到业务接收对象的强路径规则未能验证图表实例。错误动作 C5、可逆复绘 C3、持续存活的兄弟图以及全部漏检均留在原分母。','',
 '原生键盘工具栏 T1 的共享验证名次为 '+d.cases.filter(r=>r.kind==='new'&&r.id==='T1').map(r=>state(r,'shared')).join('／')+'。同作用域另有合法消费者的 T3 保持 unknown，T4 的另一所有者仍在，未得到配对加分。采集身份与公共动作是调用方的声明及观测，只适用于所列作用域和检查点。已消失的登记路径可与其他合法持有路径并存，所有输出的异常判定仍为 unknown。','',
 '## 资源与复现','',
 '严格入口计量额外的配对索引、节点与边完整性验证、登记、适配槽、候选查询和普通有界遍历。普通 R4 本已需要的堆解析和族统计单列。冷启动用最多 64 KiB 的快照头作超限拒绝，接受仍须验证实际数组与摘要。为确保失败后仍能运行原排序，普通遍历有保守预留。当前平面验证器对有效真实参考臂的 ready 堆，光读取完整节点和边表就已超额；此结论限定于这里的表示及验证器。共享消融实际支付完整验证，两份输出也各有普通分析，详见 work、ordinaryPreprocessing 和 timing。','');
 const costLines=[];
 for(const rep of ['a','b']){
  const cap=d.costs[rep],cold=d.summary[rep].new.cold.resources,shared=d.summary[rep].new.shared.resources;
  costLines.push([rep.toUpperCase(),cap.heapFiles,num(cap.rawBytes/1048576,1),num(cap.acquisitionMs/1000,1),cold.headerMinValidationRows.min+'–'+cold.headerMinValidationRows.max,
   shared.combinedGraphWork.max,shared.workerPeakKiB.max]);
 }
 lines.push(rows(['批次','新堆数','输入 MiB','采集臂耗时合计 s','新增有效参考 ready 最少节点＋边','共享消融最高工作量','共享峰值 KiB'],costLines),'',
 '在主批评分完成后，对每批的 D1、H1、C1、T1 另外串行重放，A、B 交替方法次序。统计含 CLI 启动和写出报告，占用为测到的单个工作进程峰值；没有系统级进程树 RSS 测量。','',
 rows(['方法','串行次数','耗时中位／P95 ms','峰值 RSS 中位／最高 KiB'],Object.entries(d.timing.summary).map(([k,x])=>[label[k],x.wallMs.n,x.wallMs.median+' / '+x.wallMs.p95,x.peakKiB.median+' / '+x.peakKiB.max])),'',
 '格式级小对照实际走 CLI：以 '+d.compactFormatOnly.positive.cold.charged+' 个计量单位验证 12 份小输入并在相同 '+d.compactFormatOnly.positive.cold.groups+' 族／'+d.compactFormatOnly.positive.cold.selected+' 对象中找到第 1；同作用域合法消费者反例维持未知。该对照单独列出，未计入 Chromium 命中。','',
 '全量测试 '+Object.entries(d.qa).map(([k,q])=>k.toUpperCase()+' '+q.pass+'/'+q.tests).join('，')+'。三个版本的剩余失败一致：高入度有界扫描回归，以及缺少 scripts/rxjs-lineage-gc-control.mjs。实验基于 R11 和 R4；R10 的调度修复保留在独立分支。','',
 '在独立工作树的 PowerShell 中执行。重放需要原位置保存的 R3–R11 原始输入和本轮 runs/r12-a、runs/r12-b，所有冻结摘要在评分前后核对。新采集用本地 npm 公开产物 runs/assets/chart.js-4.5.1.tgz，SRI 固定在 capture.mjs；页面由 Playwright 当地拦截并直接提供资源。','',
 '```powershell',
 'node examples/paired-entry/replay.mjs runs/recheck',
 'node src/cli.mjs candidates --rank-retention --series runs/r12-a/T1/usual/series.json --paired-entry runs/r12-a/T1/pair.json --output runs/manual-strict',
 'node src/cli.mjs candidates --rank-retention --series runs/r12-a/T1/usual/series.json --entry-ablation runs/r12-a/T1/pair.json --output runs/manual-shared',
 'node examples/paired-entry/verify.mjs examples/paired-entry/results.json',
 'node --test test/paired-entry.test.mjs test/paired-workflow.test.mjs test/retention-ranking.test.mjs',
 '```','',
 '复采时先建立空的输入父目录，再运行 replay.mjs NEW_OUTPUT NEW_RAW_PARENT recapture。旧输入的定位与参考字节保持不变。每个 CLI 的实参留在独立评分目录的 *-invocation.json，新堆在本机启用了 NTFS 透明压缩，所有摘要在核对时按原始逻辑字节计算。','',
 '提交顺序为预注册、冻结引擎和浏览器流程、冻结双方输入摘要、评分与报告。R4 继续作为默认。下一处可分别验证的瓶颈是能否在采集时产出与原堆摘要绑定、可按页验证的局部索引，并将建索引的采集成本和查询成本都单列。Chart.js 还缺少冻结规则可验证的接收对象见证；单独解决读取预算也不会补上这条路径。','',
 '公开资料见 [Chart.js 生命周期 API](https://www.chartjs.org/docs/latest/developers/api.html) 和 [4.5.1 上游发布](https://github.com/chartjs/Chart.js/releases/tag/v4.5.1)。');
 return lines.join('\n');
}
