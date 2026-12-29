# 用一次观察检验两种解释

任何能执行本地命令的 Coding Agent 都可以使用 `tools/contrast.mjs`。命令只读标准输入，不打开项目、浏览器或网络。用户自己决定用什么工具做检查。

1. 先保存初步判断和修复计划。写清楚本次操作结束的对象、仍应活跃的同伴以及哪些引用需要断开。
2. 提出一种会导致不同修复建议的竞争解释。考虑主对象已经释放时，还有哪些数据可能独立存活。
3. 选择最便宜、至少能推翻一种解释的观察。给每种解释写下预测。`yes` 和 `no` 表示必须出现或必须不出现，`either` 表示两种结果都可能。
4. 若 `distinguishes` 为 `false`，换一个观察。若某个结果会同时否定两种解释，重新考虑遗漏的持有者。不要把一次没有命中的检查直接理解为对象已回收。
5. 核对真实业务动作、代际、退出范围、同伴与实际强引用。把观测结果写入 `observed`。无法确认时保留 `unknown`。只有一个解释与观察相容也不证明它是唯一原因。
6. 独立复测修复。即使某条引用确实存在，也可能还有另一条路径阻止回收。

以下是与评测题无关的命令示例。首次运行时把 `observed` 留为 `unknown`，再把实际结果填进去。

```powershell
$plan = @{
  claims = @('owner retains payload', 'payload is cached without owner')
  test = 'Is this same owner still alive after close and collection?'
  predictions = @('yes', 'no')
  observed = 'unknown'
}
$plan | ConvertTo-Json -Compress | node.exe tools/contrast.mjs
```

工具只计算假设与观察是否矛盾。它不会验证提交者写的预测是否合理。这里的例子假定第二个解释排除其他持有者，如果缓存与仍然存活的原持有者能共存，第二个预测应为 `either`。评测时 C 组从 `lock` 回执进入同一检查，不能额外调用此命令取得免费反馈。
