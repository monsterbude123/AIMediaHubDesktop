# 最小业务闭环 — 15-bottom-panel-problems

> 由 planner agent 从 Spec BDD Scenarios 提取，从**用户视角**定义核心路径的连通步骤。
> 用于 implementer CLOSURE GATE 优先实现 + reviewer 业务闭环验证。
> 输入来源：[proposal.md](proposal.md) 6C+6NG + [spec.md §3 BDD S1-S7](specs/problems-view/spec.md) + [design.md §2 D1-D8 决策](design.md)
> 分类依据：P0 = 15 Tab 不可用则 FAIL；P1 = 增强功能，缺也不阻断核心闭环

---

## 闭环定义

用户从 StatusBar 看到问题计数 → 展开 BottomPanel → 看到问题列表 → 清除已解决问题 → 看到空状态，**最小步骤链**——每条来自 Spec BDD Scenario：

```
S1: 用户切到 problems Tab → 渲染 ProblemsView + 拉取 GET /api/diagnostics/issues + 显示问题列表（核心渲染路径）
S2: 用户选择 level=Error 过滤 → 列表筛选 + Zustand persist 持久化偏好（增强 UX）
S3: 用户点击 StatusBar「🔴 N 个问题」→ 展开 BottomPanel + 切到 problems Tab（唯一入口联动）
S4: 用户点击「清除已解决」→ 弹确认 → 调用 DELETE /api/diagnostics/issues?resolved=true（核心批量操作）
S5: API 返回空数组 → 显示「✅ 未检测到问题」空状态（基础 UX）
S6: 用户点击「导出诊断包」→ GET /api/diagnostics/export → 浏览器下载 ZIP（辅助功能）
S7: 用户勾选多条 → 点击「复制选中」→ 序列化为 Markdown 写入剪贴板（增强功能）
```

---

## 不可降级的 P0 项（闭环阻断）

> 任一未实现则 15 Tab 不可用 → 闭环 FAIL → 总分封顶 3.0

- [ ] **P0-1: 核心渲染路径** — `BottomPanelContent` activeTab='problems' 渲染 `<BottomPanelProblemsView />` 替换 `<ProblemsPlaceholder />`；useProblemsData 拉取 GET /api/diagnostics/issues；loading 显示 Skeleton；完成显示 ProblemsTable 按 timestamp 倒序（[spec.md §3 S1](../../15-bottom-panel-problems/specs/problems-view/spec.md)）
- [ ] **P0-2: StatusBar 联动唯一入口** — StatusBar 新增「🔴 N 个问题」按钮（unresolved === 0 显示「🟢 无问题」绿色；≥ 10 显示「9+」）；点击 → toggleBottomPanel() 展开 + setActiveBottomPanelTab('problems') 切 Tab；再次点击 → 折叠（activeTab 保持 problems）（[spec.md §3 S3](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [design.md §2.6 D6 方案 A](../../15-bottom-panel-problems/design.md)）
- [ ] **P0-3: 批量清除已解决** — 工具栏「清除已解决」按钮 → sonner confirm "确认清除 N 条已解决问题？" → 用户确认 → DELETE /api/diagnostics/issues?resolved=true → 成功 invalidate ['diagnostic','issues'] 重新拉取 + toast.success "已清除 N 条问题"；失败 toast.error 不回滚（[spec.md §3 S4](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [design.md §2.5 D5 方案 A](../../15-bottom-panel-problems/design.md)）
- [ ] **P0-4: 空数据空状态** — GET /api/diagnostics/issues 返回 { issues: [] } → 渲染 `<ProblemsEmptyState />` 显示「✅ 未检测到问题」+ 副文案「应用运行正常」；StatusBar diagnostic-count === 0 显示「🟢 无问题」绿色；工具栏「清除已解决」/「导出诊断包」按钮 disabled（[spec.md §3 S5](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [design.md §2.7 D7 方案 A](../../15-bottom-panel-problems/design.md)）

---

## 可降级的 P1 项（不阻断闭环）

> 闭环外，可后续实现；不实现不扣分但标注 P1 deferred

- [ ] **P1-1: 级别过滤 + Zustand persist 持久化** — 工具栏级别过滤下拉（全部/Error/Warning/Info 四选一）→ useProblemsFilterStore.setFilter() 校验后更新 + persist 写入 localStorage 'amh-problems-filter'；刷新页面自动恢复；非法值 console.warn 降级为 'all'（[spec.md §3 S2](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [spec.md §4 I2/I5](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [design.md §2.2 D2 方案 A](../../15-bottom-panel-problems/design.md)）
- [ ] **P1-2: 导出诊断包 ZIP** — 工具栏「导出诊断包」按钮 → exportDiagnosticBundle() 调 GET /api/diagnostics/export → 返回 application/zip blob → 浏览器下载文件名 `amh-diagnostic-{YYYYMMDD-HHmmss}.zip` + toast.success「诊断包已下载」；失败 toast.error（[spec.md §3 S6](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [proposal.md C3](../../15-bottom-panel-problems/proposal.md)）
- [ ] **P1-3: 多选 + 复制选中 Markdown** — 容器 useState<Set<string>> selectedIds；行 checkbox 切换 → 工具栏「已选 N 项」徽标 + 「复制选中」按钮启用；点击 → 序列化 selectedIds 为 Markdown（与 07 serializeBundleToText 风格一致）→ navigator.clipboard.writeText + toast.success；clipboard 不可用降级为 textarea 手动复制 + toast.warning（[spec.md §3 S7](../../15-bottom-panel-problems/specs/problems-view/spec.md) + [proposal.md C3 子项](../../15-bottom-panel-problems/proposal.md) + [design.md §2.5 D5 方案 A](../../15-bottom-panel-problems/design.md)）

---

## 验收标准

- 闭环中每个步骤在浏览器中**可达且可操作**（手动 + Playwright 双重验证）
- P0 项（4 条）全部实现 → 闭环 PASS；任一 P0 FAIL → 闭环 FAIL → 总分封顶 3.0
- P1 项（3 条）至少实现 1 条才达及格线；全部未实现不阻断 PASS，但 reviewer 需在 scorecard 标注 P1 deferred
- 不变式（spec §4 I1-I5）作为 P0 实施的硬约束同步验证：
  - I1 列表按 timestamp 倒序（前端 useMemo 降级）
  - I2 过滤偏好 key=`amh-problems-filter` 持久化 + 非法值降级
  - I3 StatusBar 计数与 useProblemsData().data.unresolved 严格同步（30s 轮询）
  - I4 列表渲染使用稳定 `key={issue.id}`，禁用 index/Math.random
  - I5 setFilter 内部 enum 校验，外部 setState 注入非法值 console.warn 拒绝
- 验收测试：spec §5 E1-E4 E2E 场景（启动 → 触发 issue → 切 problems → 看到问题 / StatusBar 联动完整路径 / 过滤+清除+导出全流程 / 持久化刷新恢复）
- 性能预算：首次渲染 < 100ms（10 条数据）/ 过滤切换 < 16ms（1 帧）/ 包体积增量 +12KB gzip（[spec.md §6.2](../../15-bottom-panel-problems/specs/problems-view/spec.md)）
- 安全约束：SEC-1~4 全部 PASS（不展示 token/api_key/敏感字段；导出 ZIP 脱敏；剪贴板 Markdown 脱敏；不 console.log issue 详情）

**截图存档路径**：`docs/reports/screenshots/15-bottom-panel-problems/`

> **截图清单**（与 spec §5 E1-E4 一一对应）：
> - `E1-default-view.png` — 启动后 StatusBar「🔴 3 个问题」+ BottomPanel 切到 problems 显示 3 条
> - `E2-1-collapsed.png` / `E2-2-expanded-problems.png` / `E2-3-collapsed-again.png` — StatusBar 联动完整路径
> - `E3-1-default-5-issues.png` / `E3-2-filtered-error.png` / `E3-3-after-clear.png` / `E3-4-export-success.png` — 过滤+清除+导出全流程
> - `E4-after-restart.png`（可选）— 持久化 + 刷新恢复

---

## 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-12 | 初稿 — 从 spec.md §3 S1-S7 BDD 提取 4 P0 + 3 P1 闭环清单；引用 proposal 6C + design D1-D8 决策 | planner (AI) |
