# 依赖升级风险排查

## 适用场景

维护者在季度依赖清理或漏洞响应时，面对一批待升级依赖包，需要同时回答两个问题：哪些升级可以**低风险批量推进**，哪些大版本升级因为**破坏性变更 + 影响模块广 + 测试覆盖低**而必须单独排期验证。本场景把 KPI 概览、升级风险得分条形图、风险等级筛选与依赖明细表组织在同一视图中，从同一份自包含数据计算所有数字。

## 输入与数据口径

示例包含 8 个模拟依赖包（覆盖核心运行时、构建工具、测试框架与工具库），每个包记录以下字段：

- `pkg`：包名；`ecosystem`：所属层（`runtime` / `build` / `test` / `util`）
- `bump`：升级跨度（`patch` / `minor` / `major`），基础分分别取 `10` / `25` / `60`
- `affectedModules`：受影响的业务模块数（单位：个）
- `breakingChanges`：已确认的破坏性变更项数（单位：项）
- `testCoverage`：相关模块自动化测试覆盖率（0–100，单位：%）
- `hasSecurityAdvisory`：是否存在已知安全通告（布尔值，命中 `+20` 分）

统一风险分计算方式（结果截断到 `0–100` 整数）：

- `riskScore = min(100, bumpBase + affectedModules * 3 + breakingChanges * 12 + (hasSecurityAdvisory ? 20 : 0) + round((100 - testCoverage) * 0.25))`
- 风险等级：`riskScore >= 70` 为「高风险」，`40–69` 为「中风险」，`< 40` 为「低风险」。
- 低风险且 `bump` 为 `patch` 或 `minor` 的包计入「可批量升级」。

所有指标、图表柱长、筛选计数和明细表均由 `enrichPackages()` 从同一原始数组派生，避免多处硬编码导致口径漂移。

## 实现步骤

1. 在空 `#container` 内创建带明确高度（`320px`）的图表父容器，以及 KPI 卡片区、筛选按钮组和明细表容器。
2. 调用 `enrichPackages(rawPackages)` 计算 `riskScore`、`level` 与 `batchSafe`；首屏展示全部 8 个包的总数、高风险数、受影响模块总数与可批量升级数。
3. 参考[条形图](../charts/bar.md)与 [G2 速查](../references/g2-v5-cheatsheet.md)，在固定高度容器中使用 `type: 'interval'` + `coordinate: { transform: [{ type: 'transpose' }] }` + `autoFit: true` 绘制风险分横向条形图，横轴固定 `[0, 100]`，按风险等级固定配色（高风险 `#D93026`、中风险 `#F59E0B`、低风险 `#1F9D55`）。
4. 绑定「全部 / 高风险 / 可批量升级」筛选按钮：切换筛选时复用同一个 `Chart` 实例调用 `chart.changeData(...)` 和 `chart.render()`，同时更新表格行与当前筛选说明文字；提供 `destroy()` 清理函数销毁 `Chart` 并移除事件监听和自身 DOM。

## 易错点

- 不要把「受影响模块数」在多个包之间直接相加当作**去重后**的独立模块总数；本例 KPI 明确标注为「累计影响模块次」。
- `hasSecurityAdvisory` 为真会抬高修复优先级，但并不等同于升级自身没有破坏性风险；两者应在明细表中分列展示。
- 切换筛选时若不固定 `scale.y.domain([0, 100])`，低风险子集会被自动放大到满宽，容易让读者误判风险高低。
- 动态卸载组件时需调用返回的 `destroy()`，释放 G2 `Chart` 实例与点击监听器。

## 完整案例

在安装 `@antv/g2`（v5）的 TypeScript 页面中准备空的 `#container`，导入下方文件即可运行：

- 首屏应显示：待升级 `8` 个、高风险 `4` 个、可批量升级 `2` 个。
- 切换至「高风险」时，图表与明细表应同步仅保留风险分 `>= 70` 的 4 个包，且条形长度仍按 `0–100` 绝对刻度绘制。

| 案例 | 场景 | 关键配置 |
| --- | --- | --- |
| [依赖升级风险排查](../examples/scenarios/dependency-upgrade-risk-triage.ts) | 维护者评估升级顺序与批量升级候选 | `interval` + `transpose` 横向条形图、固定 `0–100` 刻度、实例复用筛选与 `destroy()` 清理 |
