const mname={r4:'R4',r11:'R11',r13:'R13',r14:'R14'};
const sets={development:'R13 原字节开发集',independent:'新采集披露控件',history:'历史原字节',all:'历史与两种配对集'};
const fix=n=>Number.isFinite(n)?n.toFixed(3):'—';
const mib=n=>(n/1024).toFixed(1);
const ranks=s=>s.targets.filter(t=>t.positive).map(t=>t.tie?t.tie[0]===t.tie[1]?t.tie[1]:t.tie.join('–'):'漏').join('、')||'阴性';
const table=(heads,rows)=>['| '+heads.join(' | ')+' |','| '+heads.map(()=>'---').join(' | ')+' |',...rows.map(r=>'| '+r.join(' | ')+' |')].join('\n');
const pathReceivers=(e,prefix)=>e?e[prefix+'Paths']+' / '+e[prefix+'Receivers']:'无此视图';
export function render(d){
 const approved=d.decision==='conditional-improvement-retain-default-r4';
 const text=['# R14 释放动作归因与展开审查','',
  approved?'相对 R13，两次独立采集在配对模式下均通过预注册门槛。R4 单臂缺少可比较的展开视图，默认保留 bf4010c。':'至少一项预注册门槛未通过。默认保留 R4 bf4010c。','',
  '运行环境为 '+d.versions.collectorNode+' 和 '+d.versions.browser.product+'。两次采集每批均有 144 个历史窗口、12 个 R13 原字节配对和 9 个新配对。新工作流通过真实的原生 summary 控件触发 toggle 事件，两臂从同一版本进入相同的 ready 状态。公开动作选择当前消费者并撤销其订阅，常规关闭流程和四个实际复查点两臂一致。N3 和 N4 使用相同构建、同一事件 owner，分别选择左右面板。','',
  '## 固定分母与保守排名','',
  'Hit 使用同分区间末位，MRR 对每个未命中目标计零。正常及混合列为排在该窗口前列的非目标对象数。重复结果逐批给出。',''];
 const aggregate=[];
 for(const rep of ['a','b'])for(const [set,label] of Object.entries(sets))for(const m of Object.keys(mname)){
   const q=d.quality[rep][set][m];
   aggregate.push([rep.toUpperCase(),label,mname[m],q.selected+'/'+q.positive,q.hit3+'/'+q.positive,q.hit10+'/'+q.positive,fix(q.conservativeMRR),
     q.positiveUnranked+'/'+q.positive,q.normal3+'/'+q.normal10,q.mixed3+'/'+q.mixed10]);
 }
 text.push(table(['批','范围','方法','候选覆盖','Hit@3','Hit@10','MRR','正目标未入榜','正常 @3/@10','混合 @3/@10'],aggregate),'',
  'R11 仅在每批开发集的 S3、T1、C1 有同构建全参考输入。其余 9 个开发配对、9 个新配对都向旧 CLI 提交了局部格式，实际返回不兼容并回退单臂。旧方法的全部目标仍在表中。历史单臂窗口使用当时的 R4、R11、R13 CLI 原始证据，R14 逐窗重放。原 R11 条件命中另外用 R14 原生全参考入口重放。','',
  '## 原始记录和实际审查','',
  '统一从 candidates.json 的 pairedWorkflow.transitions 与 decisions 展开。下列原量为非目标或未归属接收者，路径和接收者判定分别计数。所有未决及入榜线索均要检查。R13 逐条记录原本都需判断。R14 对每个已解除的局部问题附上证据，完整逐项打印在 expanded.md 的同一张表，并在独立核验中重读原堆。P0 是整对输入无效时需审查的一项，单独保留。','');
 const reviews=[];
 for(const rep of ['a','b'])for(const set of ['development','independent'])for(const m of ['r13','r14']){
   const q=d.quality[rep][set][m],sup=d.branchReview[rep][set][m];
   reviews.push([rep.toUpperCase(),sets[set],mname[m],q.rawOtherPaths+' / '+q.rawOtherReceivers,q.requiredOtherPaths+' / '+q.requiredOtherReceivers,
     sup.manualPossibleOtherPaths+' / '+sup.manualPossibleOtherReceivers,q.manualUnits+'/'+q.rawUnits,q.unknownUnits+'/'+q.rawUnits,
     sup.manualOtherCheckpointPathRows+'/'+sup.rawOtherCheckpointPathRows,q.requiredPairs]);
 }
 text.push(table(['批','范围','方法','原始非目标路径 / 判定','需看非目标路径 / 判定','全部可能接收者口径需看','全部需看 / 原记录','未决记录 / 原记录','需看非目标子路径 / 原阶段子路径','无效整对'],reviews),'',
  'N5 的两个回调共享同一源码位置。旧转移在 A 批以目标作代表，在 B 批以正常 sibling 作代表；两批的每条转移实际都包含两个可能接收者。保守列把这两条路径及关联判定都算作可能涉及非目标，逐阶段子路径另计。记录数、子路径数和独立对象数属于不同单位。未测量工程师阅读所需分钟数。','',
  '## 逐案对照','');
 const per=[];
 for(const r of d.rows){
   const p=r.methods,old=p.r13.expanded,n=p.r14.expanded;
   const unresolved=p.r14.records.filter(x=>x.outcome==='unknown').map(x=>x.key+' '+x.reason).join(' · ')||'—';
   per.push([r.rep.toUpperCase(),r.id,r.positive.filter(Boolean).length,ranks(p.r4),ranks(p.r11),ranks(p.r13),ranks(p.r14),
     p.r14.metrics.nonTarget3+'/'+p.r14.metrics.nonTarget10,pathReceivers(old,'rawOther'),pathReceivers(n,'requiredOther'),p.r14.work.totalGraphWork,unresolved]);
 }
 text.push(table(['批','案例','正目标','R4','R11','R13','R14','R14 非目标 @3/@10','原非目标路径 / 判定','需看路径 / 判定','R14 总图工作','仍需判断'],per),'',
 'F2/M2 的原登记在两臂四个完整局部时点均消失。S3 的另一条路径属于另一个仍在工作的作用域。F3/M3 只有一个登记随参考动作消失，常规臂四次复查都存在同一回调到同一接收者的精确强槽，另一个接收者有独立路径及公开工作见证。屏蔽两臂的公开 sibling 响应后，四组对照全部回到人工审查。','',
 'N5 同源码多回调、N6 同址新绑定、N8 通过中间对象保留的订阅与 N9 同一接收者仍被第二个 owner 使用，均保留未决。N2/N7 的测试订阅实际释放，N7 的另一消费者继续响应。Chart.js 的五条原登记在常规臂缺少可核对的接收者后缀，继续全部计入审查。局部释放和未受本次动作影响都只限声明作用域。参考臂没有回调对象身份，登记连续性、全堆存活关系和异常判断保持 unknown。','',
 '## 成本与回归','');
 const costs=[];for(const rep of ['a','b'])for(const k of ['usual','reference']){
  const c=d.resources[rep].freshAcquisition[k];costs.push([rep.toUpperCase(),k,c.arms,c.savedHeaps,c.actualSnapshotCalls,c.probeCalls,c.responseRows,c.listenerRows,c.responseBytes,(c.wallMs/1000).toFixed(2),mib(c.rssPeakKiB)]);
 }
 text.push(table(['批','新采集臂','臂数','原始堆','快照命令','局部 CDP 调用','响应记录','监听明细','响应字节','采集合计秒','采集进程峰值 MiB'],costs),'',
  table(['方法','串行实跑','CLI 中位 / P95 毫秒','worker 中位 / 最大 MiB'],Object.entries(d.timing).map(([m,t])=>[mname[m],t.cliMs.n,t.cliMs.median+' / '+t.cliMs.p95,mib(t.workerPeakKiB.median)+' / '+mib(t.workerPeakKiB.max)])),'',
  '每个配对窗口的全局异常判定均为 unknown。R13 与 R14 的开发集每批各有 1/12 对无法归因，新集均为 0/9。两组的对象级漏检和展开项未决率见前表。','',
  '每例上限 16 个候选族、64 个对象、每族 8 个、总图工作 200,000 单位。A/B 批 R14 最高图工作分别为 '+d.resources.a.stageWork.r14.max+' / '+d.resources.b.stageWork.r14.max+'。额外预算包括原收据核对、常规臂精确槽、归因比较、入选及有界搜索。独立评测重新核对四个原堆的成本在排序过程之外。','',
  '专项测试 '+d.suites.focused.pass+'/'+d.suites.focused.tests+'，全套 '+d.suites.full.pass+'/'+d.suites.full.tests+'。既有失败为高入度对象的有界路径调度、缺少 scripts/rxjs-lineage-gc-control.mjs。原工作树上的未提交改动保留。首次归档在 C 盘无法解析本地依赖，未得分；正式归档放在实验树 D 盘的 configs，输入沿用已冻结字节，输出及原始堆留在本机 runs。','',
 '## 本机复核','','从实验工作树执行以下命令。完整重放的输出目录需为空，归档脚本会核对锁定依赖。','',
 '```powershell','node examples/action-attribution/verify.mjs examples/action-attribution/results.json',
 'node src/cli.mjs candidates --rank-retention --series runs/r14-a/N3/usual/series.json --local-reference runs/r14-a/N3/pair.json --output runs/manual-n3',
 'node examples/action-attribution/replay.mjs runs/recheck-r14 runs',
 '```','','输入摘要见 frozen-a.json 和 frozen-b.json。逐阶段子路径见 expanded.md。机器报表包含每个目标的普通臂 ID、名次、并列区间、未命中原因、每种展开口径、命令、预算及所有适用的历史回归。原始输入和历史归档需保留在这台机器。','');
 return text.join('\n');
}
