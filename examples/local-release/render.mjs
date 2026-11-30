const display={r4:'R4 单臂',r11:'R11 完整参考',strict12:'R12 严格',diagnostic12:'R12 完整参考诊断',local13:'R13 局部参考'};
const table=(headers,rows)=>['| '+headers.join(' | ')+' |','| '+headers.map(()=> '---').join(' | ')+' |',...rows.map(r=>'| '+r.join(' | ')+' |')].join('\n');
const f=(v,n=3)=>v===null||v===undefined?'—':Number(v).toFixed(n);
const key=v=>v&&v.length?v.join('、'):'无';
export function markdown(d){
 const s=['# R13 局部释放证据与排序','',
 '默认保留 R4 '+d.refs.r4.slice(0,7)+'。两次采集的 S3、T1、原生表单 F1、媒体音量 M1 均在严格预算内排到独占第 1。前列没有新增正常对象，展开正常与混合诊断增加了需要检查的记录，冻结的整体门槛未通过。','',
 '## 固定分母','',
 '每批重放 144 个原字节窗口、67 个历史正目标，另采 12 对 Chromium 工作流、10 个正目标，其中全新案例有 7 个正目标。负例和无效配对仍计入评价。另有每批 8 个损坏凭据反例，单列其全部正目标和拒绝结果。Hit 和 MRR 按并列末位计算，未命中贡献 0。',''];
 const rows=[];for(const rep of ['a','b'])for(const group of ['history','known','independent','fresh','all']){
  for(const [method,x] of Object.entries(d.quality[rep][group])){
   rows.push([rep.toUpperCase(),{history:'历史原字节',known:'已知流程复采',independent:'新表单及媒体',fresh:'复采合计',all:'历史＋复采'}[group],display[method],
    x.selected+'/'+x.positive,x.worst3+'/'+x.worst10,f(x.conservativeMRR),x.normal3+'/'+x.normal10,x.mixed3+'/'+x.mixed10,x.optional.nonTargetPaths+'/'+x.optional.nonTargetReceivers,x.incompatibleFullReference]);
  }
 }
 s.push(table(['批','范围','方法','入选正对象／正目标','保守 Hit@3／@10','MRR','正常审查 3／10','混合审查 3／10','展开非目标路径／对象判定','缺完整参考窗口'],rows),'',
 '新 9 例的旧配对 CLI 实际收到了局部格式并返回 unknown，表中对此使用它们的单臂回退结果；原生完整参考配对分数不可获得。S3、T1、C1 的旧方法有相同构建的此前原始参考臂，可以用新普通臂的同一份字节对照。R13 三个已知案例均只使用新采的局部参考。原 R12 的全部 288 窗口保留旧方法当时的条件结果，R13 在这些没有局部收据的原输入上重新执行了单臂 CLI。','',
 '## 各案及失败位置','',
 '每个本地对象的真实 ID、入选状态、并列区间、具体强边、操作后四次观察、其它持有者、被挤出的席位和工作量都在 results.json 的 cases；历史在 original，损坏收据在 guards。下表列出普通臂正目标名次，— 为未入榜。','');
 const ranks=(r,m)=>r.methods[m].targets?.filter(t=>t.positive).map(t=>t.rank??'—').join('/')||'正常';
 const perCase=d.cases.map(r=>{const v=r.methods.local13,p=v.paired,why=p.reason??p.decisions?.map(z=>z.reason??'限定路径差异').join(' / ');
  return [r.rep.toUpperCase()+'/'+r.id,r.positive.filter(Boolean).length,ranks(r,'r4'),ranks(r,'r11'),ranks(r,'strict12'),ranks(r,'diagnostic12'),ranks(r,'local13'),
   v.metrics.negative3+v.metrics.mixed3,v.metrics.negative10+v.metrics.mixed10,v.optional.nonTargetPaths+'/'+v.optional.nonTargetReceivers,r.budget?.graphWork,why||'普通臂缺少可验证接收者路径'];
 });
 s.push(table(['批／案','正目标','R4','R11','R12 严格','R12 诊断','R13','正常／混合 @3','@10','展开路径／判定','总工作','公开证据或缺口'],perCase),'',
 'F4 常规臂在相同源位置换成新的回调对象。F5 的 once 回调在执行时重新登记，仍然能响应。两者均保留 unknown。F3、M3 在公开释放主要消费者后，有另一个同作用域消费者继续响应，未获加分。F6 的 A/A 流程没有发生指定释放动作。C1 的 Chart.js 4.5.1 destroy 真实取消登记；普通堆缺少冻结规则可验证的图表接收者强路径，继续未覆盖。','',
 '正常 F2、M2 各有一条无法归属接收者的展开记录；混合 F3、M3 各需复核一条合法路径与一条接收者判定。已知 S3 的合法兄弟路径仍可展开，Chart.js 还保留五条无法归属的监听记录。路径和接收者判定是不同的检查项，同一对象可能出现在两处。旧严格模式没有可供展开的配对证据。','',
 '## 实际成本和可信范围','',
 '每个参考臂只观察声明的 DOM 所有者。六个对应阶段均在前后单独读全页并核对内容。参考臂不保存整堆，未启用 HeapProfiler、整堆对象追踪或先前的索引。常规臂每次保存 6 份原堆，原有取证器还发出 6 次用于分配普通堆 ID 的快照命令。计算时只在普通族统计已构建的索引上读取具体回调的强槽，逐次计入查找和扫描。','');
 const costs=[];for(const rep of ['a','b'])for(const arm of ['reference','usual']){const c=d.cost[rep][arm];
  costs.push([rep.toUpperCase(),arm==='reference'?'局部参考':'常规',c.savedHeaps,c.snapshotCDPCalls,c.probeCalls.sum,c.responses.sum,c.responseRows.sum,c.listenerRows.sum,c.responsePayloadBytes.sum,
   f(c.sumMethodMs.sum,1),f(c.armMs.sum/1000,1),f(c.collectorPeakKiB.max/1024,1),f(c.largestMeasuredBrowserProcessPeakKiB.max/1024,1)]);}
 s.push(table(['批','臂','存堆','整堆命令','探针 CDP 调用','响应','响应记录','监听明细行','响应负载字节','探针方法合计 ms','采集臂合计 s','采集器峰值 MiB','浏览器单进程最大峰值 MiB'],costs),'',
 '字节由收到的 CDP 结果在裁剪前按 UTF-8 JSON 序列化测量，协议传输封装及驱动的界面操作另行说明；Debugger 与快照通知另计。RSS 为 Windows 活进程的工作集高水位；进程树工作集之和仅为采样瞬间，未测到同时峰值。','',
 table(['参考所有者登记','实际响应业务数','明细行','实际调用','响应字节','探针观察 ms','状态'],d.calibration.cases.map(c=>[c.expected,c.responded,c.costs.listenerRows,c.costs.calls,c.costs.responseBytes,f(c.probeMs,2),c.complete?'完整':c.reason])),'',
 '候选族构造使用保守额度，凭据比较按登记行计费。高监听数标量预检仍在 Chrome 内枚举所有登记。超限后不再请求明细；并发修改可发生在计数和明细调用之间。该接口无法保证任意繁忙页面的硬性浏览器内部工作上限。对不完整、变化或不兼容的观察保持 unknown。','',
 table(['串行方法','次数','耗时中位／P95 ms','工作进程 RSS 中位／最高 MiB'],Object.entries(d.timingSummary).map(([k,v])=>[display[k],v.wallMs.n,v.wallMs.median+' / '+v.wallMs.p95,f(v.workerPeakKiB.median/1024,1)+' / '+f(v.workerPeakKiB.max/1024,1)])),'',
 'S3、T1、F1、F5、M1 的正式探针开关共 10 组双臂比较。相同普通操作和测试专用弱引用检查给出一致结果。两臂均未包装注册函数，临时调试句柄在每次读取后通过 releaseObjectGroup 释放。局部收据绑定公共源字节、路由、不同目标及隔离实例、阶段链和普通堆摘要。调用方有能力重造整套自洽数据，摘要不构成第三方认证。','',
 '同一回调在几个采样点出现只支持这些时点的当前成员身份。常规臂的接收者强路径只标在实际核实的四个 settle／复查点；参考臂对同一声明范围的空结果不证明整个堆已释放对象。全部异常判定维持 unknown。','',
 '## 本地复核','',
 '工程入口在本工作树。完整运行使用旧实验的本地原字节，公开库和依赖已锁定；R13 原始数据目录可通过 runs/r13-local 访问。命令均写入新输出目录。','',
 '```powershell','node examples/local-release/verify.mjs examples/local-release/results.json',
 'node src/cli.mjs candidates --rank-retention --series runs/r13-local/r13-a/M1/usual/series.json --local-reference runs/r13-local/r13-a/M1/pair.json --output runs/r13-local/manual-media',
 'node examples/local-release/replay.mjs runs/r13-local/recheck runs/r13-local locked',
 'node --test test/local-release.test.mjs test/paired-entry.test.mjs test/paired-workflow.test.mjs test/retention-ranking.test.mjs','```','',
 '完整套件通过 '+d.qa.r13.pass+'/'+d.qa.r13.tests+'。两个剩余项目为 R4/R11/R12 也存在的高入度有界路径调度，以及仓库缺少 scripts/rxjs-lineage-gc-control.mjs。首次跨卷归档因依赖无法解析未产出可用排序；正式评分使用工作树所在卷的冻结 CLI 和 C 盘专属原始数据，所有输入在评分前后核对。','',
 '协议与事件语义参见 [Chrome DOMDebugger](https://chromedevtools.github.io/devtools-protocol/tot/DOMDebugger/#method-getEventListeners)、[Chrome Runtime](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-releaseObjectGroup) 和 [DOM 事件标准](https://dom.spec.whatwg.org/#concept-event-listener)。');
 return s.join('\n');
}
