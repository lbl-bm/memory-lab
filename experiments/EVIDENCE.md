# Memory Lab 公开样本验证包

先看 [双视图先验消融和单边干预](ablation/REPORT.md)。对照材料包括 [同三堆比较报告](triplet/REPORT.md) 和 [多点对照](collaboration/REPORT.md)。三份报告区分了真实发行包、构造的宿主工作负载、公开已知修复和准盲迁移。

在解压后的顶层目录中，使用 Node.js 24 即可离线核对保存的输出。

```sh
node experiments/ablation/verify.mjs
node experiments/triplet/verify.mjs
node experiments/collaboration/verify.mjs
```

归档仅含实验目录的脚本、版本锁、公开样本衍生的记录和报告。没有原始堆、依赖目录、Git 历史或任何应用工作区。证据核对能验证文件摘要和内部一致性。要重新执行活体采集和完整分析，需使用对应实验分支的完整 Memory Lab 仓库，见 [双视图](ablation/README.md) 和 [同三堆](triplet/README.md) 复跑步骤。
