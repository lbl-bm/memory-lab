const cell = value => String(value ?? 'unknown').replace(/[\r\n]+/g, ' ').replaceAll('|', '\\|').replaceAll('`', '\\`').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const classifications = { 'continuous-growth': '连续数量增长', 'accumulating-survivors': '多批新对象持续存活', 'stable-new-survivors': '新对象稳定保留（也可能是合法缓存）' };

export function renderCandidateReport(report) {
  const lines = ['# 通用内存候选排查', '', `分析状态：${cell(report.status)}。泄漏结论：尚未判定。`, ''];
  const ranking = report.retentionRanking;
  const stage = point => `${point.phase}-${point.cycle}`;
  if (ranking) {
    const { status, reason, ranked, unranked, scope, pathCheckpoint, checkpoints, anomalyAssessment } = ranking;
    const result = reason ? `探索性排序 ${cell(status)}。原因 ${cell(reason)}。`
      : `探索性排序 ${cell(status)}。入榜 ${ranked.length} 个，未入榜 ${unranked.length} 个。此处展示前 ${Math.min(10, ranked.length)} 个，JSON 列出全部样本。`;
    lines.push('## 持续保留线索排序', '', result, '',
      `异常判定 ${cell(anomalyAssessment.status)}。${ranking.listenerWitness ? '本次核对堆对象、接收者槽位及可验证的监听器登记。' : '本次只观察堆中的对象和引用。'}判断预期寿命还需要独立的容量、释放规则或干预证据。`, '',
      '样本范围为基线未观测到、在最后一次关闭检查点属于候选组的抽样对象。采集会话与同一 isolate 身份由调用者声明。', '',
      `已检查 ${cell(scope.inspectedInstanceCount)} 个对象，已选组 ${cell(scope.selectedGroupCount)}，未选组 ${cell(scope.omittedGroupCount)}，已选组内遗漏对象 ${cell(scope.omittedInstanceCountInSelectedGroups)}。未选组内对象数未枚举。基线已有对象、筛选范围外的对象和超出预算的样本均可能遗漏。`, '');
    if (ranking.offlinePaths) {
      const v = ranking.offlinePaths;
      if(v.turnover) lines.push(`同一集合的更替证据覆盖 ${v.turnover.promoted} 个对象。R8 原榜 ${v.turnover.originalR8Order.length} 个对象均可审查。合法保留的成员也可能跨越多次更替。`, '');
      lines.push(`离线核对了 ${v.eligibleTemplates} 条绑定接收者模板，新增 ${v.added} 个对象。各阶段合计检查 ${v.examinedSlots} 个出边槽位，与原图查询共用 ${v.combinedEdges}/${v.combinedLimit} 条边的预算。未能完整核对的路径仍未知。`, '');
    }
    if (ranking.cleanupWitness) {
      const w=ranking.cleanupWitness;
      lines.push(`已完成清理机会的见证 ${cell(w.status)}。匹配对象 ${w.matchedObjects} 个。原因 ${cell(w.reason)}。JSON 列出每项调用、登记及阶段。`, '');
    }
    if (ranking.listenerWitness) {
      const observation = ranking.listenerWitness;
      lines.push(`浏览器事件登记见证 ${cell(observation.status)}。${observation.reason ? ' 原因 ' + cell(observation.reason) + '。' : ' 采集者在每份快照前后读取同一 DOM 节点的原始监听器，并核对快照摘要。原生容器边仅供遍历。'}`, '');
    }
    const dispatch = ranking.listenerWitness?.dispatchCoverage;
    if (dispatch) lines.push(`版本化分派见证覆盖 ${dispatch.rows.length}/${dispatch.inspected} 个已检查对象（至少一个检查点）。JSON 给出每个对象的观测阶段。排序仍要求重复持有和近期增长，异常判定仍为 unknown。`, '');
    if (pathCheckpoint) {
      lines.push(`候选路径取自 ${stage(pathCheckpoint)}，只展示当时观察到的一条路径。其他持有者和根因仍未知。${ranking.listenerWitness ? '排序行逐阶段核对其对应的见证，通用候选图可能展示另一条字面路径。' : '各检查点单独核对同一对象链、具名属性及数组成员关系。'}`, '');
      for (const row of ranked.slice(0, 10)) {
        if (row.growthBasis === 'completed-cleanup-opportunity') {
          const w=row.cleanup[0];
          lines.push(`${row.rank}. ${cell(row.name)} #${row.nodeId}，作用域 #${w.scopeId} 的清理调用已完成。同一登记 #${w.recordId} 跨 settle 和复查仍沿所列路径持有此对象。其他持有原因未知。`);
          continue;
        }
        const growth = row.growthBasis === 'same-owner-member-turnover' ? ` 集合 #${row.turnover.collectionId} 中成员 #${row.turnover.memberId} 持续存在，${row.turnover.cohorts.length} 批随后进入的成员已离开并出现替代成员。` : row.growthBasis === 'offline-bound-member' ? ` 数组 #${row.growthHolderId} 中观测到的不同成员数为 ${row.growthOccupancy.map(n=>n??'?').join(' / ')}。同一绑定函数与接收者已逐阶段复核。` : row.growthBasis === 'verified-dispatch-cohort' ? ` 原生分派函数 #${row.observedPath.registration.originalHandlerId} 对应 jQuery 3.7.1 的应用回调 #${row.observedPath.dispatch.applicationHandlerId}。各阶段不同应用回调数为 ${row.growthOccupancy.join(' / ')}。` : row.growthBasis === 'registered-listener-cohort' ? ` 采集时根 #${row.rootId} 的事件 ${cell(row.observedPath.registration.eventType)} 登记了原始回调 #${row.observedPath.registration.originalHandlerId}。同类型、同捕获标记的回调数为 ${row.growthOccupancy.join(' / ')}。` : row.growthBasis === 'parent-of-single-child-holder' ? ` 上一级集合 #${row.growthHolderId} 的子对象数持续增长。` : '';
        lines.push(`${row.rank}. ${cell(row.name)} #${row.nodeId}，在截至 ${stage(pathCheckpoint)} 的连续 ${row.consecutiveCloses} 次关闭检查点观察到指向该对象的链，当时的直接持有者为 #${row.holderId}。${growth}`);
      }
      const followup = checkpoints.find(point => point.phase === 'followup');
      const lost = unranked.filter(row => row.observations && !row.observations.at(-1));
      if (followup && lost.length) {
        lines.push('', `${stage(followup)} 未观察到原路径的对象共 ${lost.length} 个，当时的持有者未知。下列最多展示十个。`);
        for (const row of lost.slice(0, 10)) lines.push(`- 对象 #${row.nodeId}，#${row.holderId} 是 ${stage(pathCheckpoint)} 观察到的直接持有者。`);
      }
      lines.push('');
    }
  }
  if (report.error) return [...lines, cell(report.error.message), ''].join('\n');
  if (ranking?.reason) return lines.join('\n');
  lines.push(`候选组 ${report.candidateGroupCount}；入选对象 ${report.selectedInstanceCount}；未选组 ${report.omittedGroupCount}；入选组内未选对象 ${report.omittedInstanceCount}。`, '',
    '组的顺序按候选信号排序，不是已确认泄漏概率。保留大小只对声明的字面图成立，多个对象的保留字节不能相加。', '',
    `源码位置提示覆盖 ${report.sourceMapping?.coverage?.instancesWithHints ?? 0}/${report.selectedInstanceCount} 个入选对象。提示来自路径节点的 V8 位置；不等于分配栈、引用写入行或修复行。`, '');
  if (report.completeness?.witnessPathCount !== undefined) lines.push(`已证最短路径 ${report.completeness.provenShortestPathCount} 条；另有 ${report.completeness.witnessPathCount} 条有效字面路径尚未证明最短；${report.completeness.pathUnavailableCount} 个对象没有可展示路径。未证最短的搜索仍标为 incomplete。`, '');
  if (report.graphSummary?.status === 'incomplete') lines.push(`保留大小未计算：${cell(report.graphSummary.reason)}；已完成的候选、路径与源码提示继续保留。`, '');
  for (const group of report.groups ?? []) {
    lines.push(`## ${cell(group.name)} · ${cell(classifications[group.classification] ?? group.classification)}`, '',
      `数量序列：${group.counts.join(' / ')}；基线后新身份序列：${group.baselineAbsentByPoint?.join(' / ') ?? 'unknown'}。`, '',
      `已选 ${group.selectedInstanceCount}/${group.eligibleInstanceCount} 个对象；最终复查身份状态：${cell(group.candidateIdentityFollowup?.status)}。`, '');
    for (const instance of group.instances.slice(0, 3)) {
      lines.push(`- 对象 ${instance.nodeId}：观察于 ${instance.observedBackCount} 个返回检查点；最终复查 ${cell(instance.followup)}；路径 ${cell(instance.path?.outcome)}。`);
      const edges = (instance.path?.path ?? instance.path?.witnessPath)?.edges;
      if (instance.path?.witnessPath) lines.push('  已找到有效字面路径，最短性未证；搜索仍不完整。');
      const pathLabel = instance.path?.checkpoint ? `持有路径边（${stage(instance.path.checkpoint)}）` : '持有路径边';
      if (edges) lines.push(`  ${pathLabel}：${edges.slice(-10).map(edge => cell(edge.nameOrIndex)).join(' → ')}${edges.length > 10 ? '（仅展示末十条，JSON 保留完整路径）' : ''}。`);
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
