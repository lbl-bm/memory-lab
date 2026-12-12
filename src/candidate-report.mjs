const cell = value => String(value ?? 'unknown').replace(/[\r\n]+/g, ' ').replaceAll('|', '\\|').replaceAll('`', '\\`').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const classifications = { 'continuous-growth': '连续数量增长', 'accumulating-survivors': '多批新对象持续存活', 'stable-new-survivors': '新对象稳定保留（也可能是合法缓存）' };

export function renderCandidateReport(report) {
  const lines = ['# 通用内存候选排查', '', `分析状态：${cell(report.status)}。泄漏结论：尚未判定。`, ''];
  if (report.error) return [...lines, cell(report.error.message), ''].join('\n');
  lines.push(`候选组 ${report.candidateGroupCount}；入选对象 ${report.selectedInstanceCount}；未选组 ${report.omittedGroupCount}；入选组内未选对象 ${report.omittedInstanceCount}。`, '',
    '组的顺序按候选信号排序，不是已确认泄漏概率。保留大小只对声明的字面图成立，多个对象的保留字节不能相加。', '',
    `源码位置提示覆盖 ${report.sourceMapping?.coverage?.instancesWithHints ?? 0}/${report.selectedInstanceCount} 个入选对象。提示来自路径节点的 V8 位置；不等于分配栈、引用写入行或修复行。`, '');
  if (report.completeness?.witnessPathCount !== undefined) lines.push(`已证最短路径 ${report.completeness.provenShortestPathCount} 条；另有 ${report.completeness.witnessPathCount} 条有效字面路径尚未证明最短；${report.completeness.pathUnavailableCount} 个对象没有可展示路径。未证最短的搜索仍标为 incomplete。`, '');
  if (report.graphSummary?.status === 'incomplete') lines.push(`保留大小未计算：${cell(report.graphSummary.reason)}；已完成的候选、路径与源码提示继续保留。`, '');
  if (report.ownership) {
    const { firstEvidence: first, status, reason } = report.ownership;
    lines.push('## 作用域结束后的持有证据', '', '实验状态 ' + cell(status) + (reason ? ' · ' + cell(reason) : ''), '');
    if (first?.property) lines.push(`优先复查对象 ${first.holderId} 的属性 ${cell(first.property)}。${first.closedScopes} 个已结束作用域留下不同实例，末次对象 ${first.receiverId} 在复查时仍被持有。`, '',
      '写入栈 ' + cell(first.registration?.join(' ← ')), '');
    else if (first) lines.push(`优先复查 ${cell(first.receiver)}（原始全量分组第 ${first.baselineRank} 名）。${first.closedScopes} 个已结束作用域仍有订阅证据。只针对命中的实例，同组可有正常共享对象。`, '',
      '注册栈 ' + cell(first.registration?.join(' ← ')), '', '同一创建路径下其他订阅的清理栈（待核实） ' + cell(first.reviewTeardown?.join(' ← ')), '');
    else lines.push('未得到满足条件的责任边。不能据此确认无泄漏。', '');
  }
  if (report.listenerLifecycle) {
    const { ranking, listeners, summary } = report.listenerLifecycle;
    lines.push('## 监听器生命周期实验', '', '仅对原有入选组重排。优先级依据为声明的独占作用域结束后仍触发回调，并且堆中有对应持有路径。该信号不能独立证实泄漏。', '');
    if (summary.reason) lines.push('无法判断：' + cell(summary.reason), '');
    for (const row of ranking) lines.push(`- 第 ${row.rank} 名（原第 ${row.baselineRank} 名） ${cell(row.name)}${row.supported ? ' · 有越界证据' : ''}`);
    lines.push('');
    for (const r of listeners) {
      const location = r.registration ? `${cell(r.registration.filename)}:${r.registration.line}:${r.registration.column}` : 'unknown';
      lines.push(`- ${cell(r.resourceId)} · ${location} · ${cell(r.scopeId)} · ${cell(r.status)}${r.reason ? ' · ' + cell(r.reason) : ''}`);
      if (r.path) lines.push(`  注册 #${r.registrationSequence}，作用域结束 #${r.endSequence}，复查触发 #${r.firedSequence}。对象 ${r.path.nodeId}，持有路径 ${r.path.edges.map(edge => cell(edge.name)).join(' → ')}。`);
    }
    lines.push('', '## 原始排序与证据', '');
  }
  for (const group of report.groups ?? []) {
    lines.push(`## ${cell(group.name)} · ${cell(classifications[group.classification] ?? group.classification)}`, '',
      `数量序列：${group.counts.join(' / ')}；基线后新身份序列：${group.baselineAbsentByPoint?.join(' / ') ?? 'unknown'}。`, '',
      `已选 ${group.selectedInstanceCount}/${group.eligibleInstanceCount} 个对象；最终复查身份状态：${cell(group.candidateIdentityFollowup?.status)}。`, '');
    for (const instance of group.instances.slice(0, 3)) {
      lines.push(`- 对象 ${instance.nodeId}：观察于 ${instance.observedBackCount} 个返回检查点；最终复查 ${cell(instance.followup)}；路径 ${cell(instance.path?.outcome)}。`);
      const edges = (instance.path?.path ?? instance.path?.witnessPath)?.edges;
      if (instance.path?.witnessPath) lines.push('  已找到有效字面路径，最短性未证；搜索仍不完整。');
      if (edges) lines.push(`  持有路径边：${edges.slice(-10).map(edge => cell(edge.nameOrIndex)).join(' → ')}${edges.length > 10 ? '（仅展示末十条，JSON 保留完整路径）' : ''}。`);
      const hints = instance.sourceHints?.hints ?? [];
      if (!hints.length) lines.push(`  源码未知：${cell(instance.sourceHints?.unknownReasons?.join(', '))}。`);
      for (const hint of hints.slice(0, 3)) lines.push(`  V8 位置线索：${cell(hint.generated.url ?? 'scriptId=' + hint.generated.scriptId)}:${hint.generated.line}:${hint.generated.column}，路径节点 ${cell(hint.nodeName)}。`);
    }
    if (group.instances.length > 3) lines.push(`其余 ${group.instances.length - 3} 个入选对象见同目录 candidates.json。`);
    lines.push('');
  }
  lines.push('## 下一步复查', '', '先确认该操作结束后哪些对象应释放，再检查报告中的持有者和源码线索。针对可疑调用补采注册、容器写入或分配证据，然后用同一操作验证真实修复。稳定缓存、未知源码和被预算排除的对象均不能据此判定为正常或泄漏。', '');
  return lines.join('\n');
}
