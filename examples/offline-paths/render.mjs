const norm=n=>n===null||n===undefined?'—':Number(n).toFixed(4);
const rankList=v=>v.targets.map(t=>t.rank?(t.tie[0]===t.tie[1]?String(t.rank):t.rank+' ['+t.tie.join('–')+']'):t.present?(t.selected?'路径或规则未通过':'未选'):'已释放').join(' / ');
const reviews=v=>v.metrics.nonTarget3+'/'+v.metrics.nonTarget10;
export function render(s){
 const l=['# R8 离线绑定路径的实测结果','','R4 保留为默认排序。R7 的清理凭据模式和 R8 的纯堆路径模式均独立触发。两套新采集使用同一冻结方案，登记、清理、标签和响应记录均未交给 R8。','',
 '## 按目标计的排序结果','',
 '每套采集单列。Hit 使用实际显示名次，并列保守列把同分段取末位。MRR 的分母包含该范围所有预注册正目标，每个漏检记零。负例审查量统计完整对象榜单的前 3 / 前 10 项。','',
 '| 采集 | 范围 | 方法 | 正目标 | Hit@3 / @10 | 保守 Hit@3 / @10 | 保守 MRR | 负例数 | 负例审查 @3 / @10 | 已选正目标 | 路径不足 |','|---|---|---|---:|---|---|---:|---:|---|---:|---:|'];
 for(const [c,scopes] of Object.entries(s.aggregate))for(const [label,key] of [['历史','history'],['新增','fresh'],['留出','heldOut'],['无附加证据','heapOnly'],['完整','all']])for(const m of ['r4','r7','r8']){
  const a=scopes[key][m];l.push('| '+[c,label,m,a.denominator,a.hit3+' / '+a.hit10,a.worstHit3+' / '+a.worstHit10,norm(a.worstMRR),a.negativeCases,a.negativeCase3+' / '+a.negativeCase10,a.selectedPositive,a.pathMissing].join(' | ')+' |');}
 l.push('','历史结果中，触及选样限制的 50 次案例覆盖 34 个正目标，其中 22 个已入选但没有受支持的强路径。其余 66 次案例覆盖 18 个正目标，其中 2 个同样缺乏路径，另 2 个位于第 5 名。52 个正目标全数入选。遗漏组的对象总数未知，不能把有标签目标的覆盖外推到整个堆。J01 与 H01 原报告展示了数组至绑定接收者的后缀；其路径起点是原生 DOM，对这些病例仍给未知。','',
 '## 新对照和审查代价','',
 'A 系列逐帧触发浏览器 requestAnimationFrame。V 系列用 MessageChannel 驱动公开 Vue 2.7.16 的实例事件总线。V1–V5 的对象结果在实现提交后才评分。两者均为本地构造的业务寿命对照。Vue 的可用性于已缓存发布包上核对，案例不指向 Vue 上游缺陷。每个正负例均为首次挂载的独立对象标签。A2、V2 和 V4 的第一项真实移除，A4 容量为 2，五轮产生三次淘汰。A3 与 V3 的容量为 10，采集期间合法预热。最终堆对象身份和响应计数独立核对。','',
 '| 采集 | 案例 | 组成 | R4 → R8 非目标审查 @3 / @10 | 正常标签新增 @3 / @10 |','|---|---|---|---|---|');
 for(const g of s.gates.reviewRegressions){const set=s.sets.find(v=>v.name===g.set),r=set.rows.find(v=>v.id===g.id);l.push('| '+[g.set,g.id,g.kind,reviews(r.r4)+' → '+reviews(r.r8),g.normalLabels3+' / '+g.normalLabels10].join(' | ')+' |');}
 l.push('','混合案例中，额外对象的真实业务寿命没有逐项标注，表中计入工程师实际可见的非目标条目。负例中的每个可见条目均计入正常审查量。完整比对保留所有子对象、位置与未命中。','',
 '## 成本与界限','',
 '| 采集 | 方法 | 入选对象 / 预算 | 截断案例 | 遗漏组 / 组内对象 | 用时中位 / P95 ms | 峰值 RSS MiB | 最大边检查数 | 额外阶段读取数 |','|---|---|---:|---:|---|---|---:|---:|---:|');
 for(const [c,v] of Object.entries(s.aggregate))for(const m of ['r4','r7','r8']){const a=v.all[m];l.push('| '+[c,m,a.selected+' / '+a.sampledCaseBudget,a.truncated,a.omittedGroups+' / '+a.omittedWithinGroups,a.elapsedMs.p50+' / '+a.elapsedMs.p95,(a.rssKiB.max/1024).toFixed(1),a.edgeWork.max,a.addedHeapReads].join(' | ')+' |');}
 l.push('','全量分片并行运行，分片内相同字节的四个 CLI 串行执行。独立的十组顺序交替配对在全量结束后单独运行。额外读取是无法与 R4 排序共享的阶段堆解析。采集、审核标签及本地诊断不计入 CLI 用时。','',
 '| 采集、案例 | R4 / R8 ms | R4 / R8 峰值 MiB | 复验边槽 | 额外读堆 |','|---|---|---|---:|---:|');
 for(const r of s.serialLatency??[])l.push('| '+[r.name+' '+r.id,r.r4.ms+' / '+r.r8.ms,(r.r4.rssKiB/1024).toFixed(1)+' / '+(r.r8.rssKiB/1024).toFixed(1),r.r8.slots,r.r8.extraReads].join(' | ')+' |');
 l.push('','对象上限 64，每组最多 8 个对象、至多 16 组。每串采集最多 12 个阶段，每个文件最多 256 MiB。字面路径先使用原有 200,000 条边上限，复验最多取剩余中的 8,192 个槽位。工作进程限制为 512 MiB old space、768 MiB 峰值 RSS、60 秒。实验增加的阶段坐标数组总计最多 8 MiB，使用已有普查扫描填充，未建立额外的全堆反向图。','',
 '复验只承认已返回的一条有界字面路径。声明的 JavaScript 根经过具名属性和单次数组成员关系，最终以绑定函数的两个唯一内部槽位核对调用目标和接收者。数组位置可以移动，集合、成员、回调和接收者身份必须在所报告阶段一致。弱边、图捷径、原生根、通用内部边和词法闭包链都超出本轮范围。声明的 isolate 身份仍由调用者提供，异常判定全部为 unknown。该见证仅描述采样阶段的一条持有关系。绑定函数字段含义见 [ECMAScript](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-bound-function-exotic-objects) 和 [V8 堆快照生成器](https://chromium.googlesource.com/v8/v8/+/master/src/profiler/heap-snapshot-generator.cc)。','',
 'R8 的路径证据能够解释持续保留，但相同的合法预热产生相同的增长和回调响应。下一项可实测的问题是同一工作负载在独立可见的容量命中或淘汰前后，哪些对象实际释放。冻结输入只有五轮，无法从这些离线前缀推导尚未发生的生命周期。词法回调 V5 以及原生根仍是独立覆盖缺口。','',
 '## 所有逐案对象结果','',
 '目标列按原始 oracle 顺序。+ 为正目标，− 为正常对照。方括号给出并列区间。无分母表示纯负例；每行仍给出所有可见非目标审查数。目标顺序、ID、支持证据、阶段缺口、遗漏数、回调响应、资源测量以及未产出标记见同目录 results.json。','',
 '| 集合 | 案例 | 标签 / 正目标分母 | R4 | R7 条件 | R8 | 非目标审查 R4 → R8（@3/@10）| 漏组 / 组内遗漏 |','|---|---|---|---|---|---|---|---|');
 for(const set of s.sets)for(const r of set.rows){
  if(r.status!=='paired'){l.push('| '+set.name+' | '+r.id+' | '+r.status+' | | | | | |');continue;}
  l.push('| '+[set.name,r.id,r.positive.map(v=>v?'+':'−').join(' ')+' / '+r.r4.metrics.positive,rankList(r.r4),rankList(r.r7),rankList(r.r8),reviews(r.r4)+' → '+reviews(r.r8),r.r8.omittedGroups+' / '+r.r8.omittedInGroups].join(' | ')+' |');}
 return l.join('\n')+'\n';
}
