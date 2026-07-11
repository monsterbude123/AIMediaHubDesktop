# 05-handoff.md — 移交清单

> **目的**：为 Phase 4（Contract）/ Phase 5（Plan）/ Phase 6（Code）阶段的 implementer / reviewer / doc-updater 提供完整的移交信息
> **关联 spec**: [../spec.md](../spec.md)
> **设计标准**: [../../../standards/module-integration.md](../../../standards/module-integration.md)

---

## 1. 已知待定（Open Questions）

来自 proposal §8 + spec §12：

- [ ] **OQ3**: timer 周期 5s 是否可配置 → spec §5.3 已决策：**可配置**（已加入 SystemSettingsPage 滑块）
- [ ] **OQ4**: 暗色主题下圆点对比度 → spec §3.1 已决策：暗色 idle 用 `#7f8c8d`（对比度从 3.2:1 提升至 3.5:1）
- [ ] **OQ5**: 18-diagnostic 旧路径保留期 → proposal NG9 已决策：**1 个 release**（v0.1 → v0.2 期间）
- [ ] **OQ6**（spec 阶段新增）: 圆点 click 是否弹 popover → spec §12 已决策：**仅 hover tooltip**，不引入 popover

---

## 2. 设计决策记录

### 2.1 已固化决策

| 编号 | 决策 | 理由 | 影响 |
|------|------|------|------|
| **D2** | 保留模块名 `diagnostic::build_routes()` 不变 | 模块名/函数名是 Rust 内部标识符，仅路径变 | 后端 1 文件 7+ 处 + 测试 1 文件 18 处 |
| **D3** | 不引入 `/api/v1/diagnostics/*` | 18 design §2.1 D1 决策：diagnostic 子系统不带 v1 | 19 继承 |
| **D4** | 不做路径版本协商（`Accept: application/vnd.amh.v2+json`） | URL 路径显式表达破坏性变更，更简单 | 客户端 fetch 跟随 301 |
| **D5** | 圆点用 div + absolute 定位 | 不影响 button 布局 / 不引入新依赖 | 前端 0 行新依赖 |
| **D6** | `useSourceHealth` 状态用 useState + setInterval | 不引新依赖（如 zustand selector / react-query） | 前端 0 行新依赖 |
| **D7** | `SourceHealthBanner` 复用 `SseReconnectBanner` 视觉风格 | 视觉一致性 + 减少设计工作量 | 复用 shadow/border/transition token |
| **D8** | 通过 `ModuleConfigContribution` 协议贡献配置项 | 按 standards/module-integration §4 职责划分 | 不直接写 `useAppConfigStore.ui.*` |
| **D9** | 圆点 z-index: 1 + pointer-events: none | 不阻挡 source 按钮 click | LogFilterBar 既有 click 行为不变 |
| **D10** | Emit 防抖默认 60s（cooldownMs） | 平衡「及时反馈」与「防风暴」 | 用户可配置 |

### 2.2 待 implementer 决策

| 编号 | 决策点 | 建议默认 | 待定原因 |
|------|--------|----------|----------|
| **D-TBD-1** | `useSourceHealth` 是否独立 hook vs 直接写在 useLogStream | 独立 hook（便于单测） | — |
| **D-TBD-2** | 联通 API 缓存策略（前端缓存 30s?） | 不缓存（实时性优先） | — |
| **D-TBD-3** | 重试联通按钮的 loading 态展示 | spinner 200ms | — |
| **D-TBD-4** | Banner「静音 5 分钟」是否持久化 | 不持久化（仅运行时） | — |

---

## 3. 关联 spec 章节索引

| 主题 | spec 章节 |
|------|----------|
| BDD 场景 | [spec.md §2](../spec.md#2-bdd-场景5-个覆盖启动运行配置迁移反向语义) |
| Invariants | [spec.md §3](../spec.md#3-invariants永真性质-3-条) |
| E2E 场景 | [spec.md §4](../spec.md#4-e2e-场景-4-个) |
| 数据契约 | [spec.md §5](../spec.md#5-数据契约粗描phase-4-细化) |
| 组件契约 | [spec.md §6](../spec.md#6-组件契约) |
| 非功能需求 | [spec.md §7](../spec.md#7-非功能需求) |
| 风险 | [spec.md §8](../spec.md#8-风险与缓解重述-proposal-r1-r11phase-1-context-已确认-low) |
| 测试策略 | [spec.md §9](../spec.md#9-测试策略) |
| 实施拆分 | [spec.md §11](../spec.md#11-实施拆分用户决策-10-r11) |
| DoD | [spec.md §13](../spec.md#13-doddefinition-of-done) |

---

## 4. 关联原型章节索引

| 主题 | 文件 |
|------|------|
| 空间布局（线框图） | [01-wireframes.md](./01-wireframes.md) |
| 交互行为 | [02-interactions.md](./02-interactions.md) |
| 视觉细节（颜色 / 间距 / 动画） | [03-styles.md](./03-styles.md) |
| 状态机 | [04-states.md](./04-states.md) |
| 公共资源 | [_shared/](./_shared/) |

---

## 5. 关键设计模式

### 5.1 「容器拥有 / 业务贡献」配置模式

按 module-integration §4.6：

- **容器**（10-app-shell）拥有 `useAppConfigStore` setter
- **业务模块**（19）通过 `registerContribution` 贡献设置项
- **SystemSettingsPage** 读取 `contributions` 渲染

19 的实现位置：`src/shared/module-registry.tsx` 末尾追加 `DIAGNOSTIC_HEALTH_CONTRIBUTION`

### 5.2 「反向异常语义」可视化

「看不见绿点 = 异常」是本 change 的核心 UX 原则：

- 默认状态：**显示**健康绿点
- 异常状态：**隐藏**绿点 + 显示灰点
- 双重反馈：UI（SourceHealthBanner）+ 诊断日志（emit）

### 5.3 「状态机不变量」优先

状态转换条件优先于「自由切换」：

- 所有转换在状态机中有明确触发条件
- 不允许「healthy → unhealthy」的隐式切换
- 状态机不变量对应 spec §3 Invariant 1

### 5.4 「Emit 幂等性」防风暴

`emit_diagnostic_issue` 是昂贵的副作用，必须幂等：

- 每个 source 维护 `lastEmitAtMs`
- cooldownMs 窗口内仅 1 次
- 状态从 idle → healthy → idle 重新计时（可重新 emit）

### 5.5 「双路由兼容」迁移模式

18-diagnostic 4 端点路径迁移：

- **M1**（本 change）：双路由注册 + 旧路径 301
- **M4**（下个 release）：删除旧路径
- **C28**：15 contract 文档回流校准（24h SLA）

---

## 6. 验证清单（implementer 必查）

### 6.1 编码前

- [ ] 阅读 spec.md 全部章节
- [ ] 阅读本文件（05-handoff.md）全部章节
- [ ] 阅读 module-integration.md §4（ModuleConfigContribution）
- [ ] 阅读 module-integration.md §7（响应式 + 紧凑 UI）
- [ ] 运行 `pnpm tsc --noEmit` 确认 baseline 无错
- [ ] 运行 `pnpm vitest run` 确认 baseline 全过
- [ ] gitnexus impact() 跑通（确保风险等级 ≤ MEDIUM）

### 6.2 编码中

- [ ] 单元测试先写（RED），实现后 GREEN
- [ ] 每完成 1 个 commit 跑相关测试
- [ ] 每完成 1 个 commit 跑 tsc / lint
- [ ] 圆点 z-index: 1 + pointer-events: none（不阻挡 click）
- [ ] 圆点对比度 ≥ 3:1（亮/暗双主题）
- [ ] Emit 幂等性测试通过（cooldownMs 窗口内 1 次）
- [ ] Timer 清理（unmount + SSE 断开 + page hidden）
- [ ] 18-diagnostic 22 个 contract test 全过
- [ ] 联通 API < 200ms
- [ ] LogFilterBar 向后兼容（不传 sourceHealth props 不报错）

### 6.3 编码后

- [ ] `pnpm tsc --noEmit` 0 errors
- [ ] `pnpm vitest run` 全部通过
- [ ] 覆盖率 ≥ 80%（hook + 组件 + store）
- [ ] 视觉回归测试（亮/暗 + 3 状态 + tooltip）
- [ ] E2E 4 个场景全过
- [ ] grep `'/api/diagnostic[^s]'` 在 src/ 下零命中
- [ ] grep `'/api/diagnostic[^s]'` 在 docs/ 下零命中（排除 v0.1 归档）
- [ ] detect_changes() 影响面 < 15 文件
- [ ] 视觉验收（vision-audit）通过

---

## 7. 评审检查点（reviewer 必查）

### 7.1 设计评审

- [ ] spec.md 与实现一致（BDD / Invariants / E2E 全部覆盖）
- [ ] prototypes/ 5 段必出且与实现一致
- [ ] 状态机严格遵守 spec §3 Invariant 1
- [ ] 状态转换有明确触发条件（无隐式切换）

### 7.2 代码评审

- [ ] 无过度工程（ponytail 原则）
- [ ] 无新增依赖（D5 / D6 决策）
- [ ] 圆点用 div + absolute，无新组件库
- [ ] useSourceHealth 独立 hook（便于单测）
- [ ] ModuleConfigContribution 正确注册
- [ ] 18-diagnostic 路由迁移 100% 完成
- [ ] Emit 幂等性测试断言明确

### 7.3 文档评审

- [ ] 18-diagnostic docs/ 4 文件 URL 同步（C27）
- [ ] 15 contract §1.1.1/1.2.1/1.3.1/1.4.1 URL 同步（C28）
- [ ] ARCHITECTURE.md 加「源健康度监控」段落
- [ ] docs/contracts/api-contracts.md 加 `GET /api/diagnostics/connectivity` 契约
- [ ] docs/contracts/domain-models.md 加 `SourceReadiness` 模型
- [ ] docs/modules/05-shared-module.md 加 `useSourceHealth` hook 边界说明

### 7.4 验收门禁

- [ ] DoD §13 全部勾选
- [ ] strict.md 阶段门禁 0-8 全部 PASS
- [ ] GitNexus impact() 风险等级 ≤ MEDIUM
- [ ] 视觉验收（vision-audit）通过

---

## 8. doc-updater 必做

### 8.1 19 docs/ 同步

- [ ] `docs/ARCHITECTURE.md` 加「源健康度监控」段落
- [ ] `docs/contracts/api-contracts.md` 加 `GET /api/diagnostics/connectivity` 契约
- [ ] `docs/contracts/domain-models.md` 加 `SourceReadiness` 模型
- [ ] `docs/modules/05-shared-module.md`（或新建）描述 useSourceHealth hook 边界

### 8.2 18-diagnostic docs/ 同步（C27）

- [ ] `docs/specs/changes/18-diagnostic-issues-api/proposal.md` URL 字符串更新（§API Contracts 4 处）
- [ ] `docs/specs/changes/18-diagnostic-issues-api/design.md` URL + 方案对比叙事更新（§2.1 6+ 次）
- [ ] `docs/specs/changes/18-diagnostic-issues-api/tasks.md` URL 更新（任务标题/契约引用 5+ 处）
- [ ] `docs/specs/changes/18-diagnostic-issues-api/contracts/api-contracts.md` URL 更新（4 处权威源）

### 8.3 15 contract 回流（C28，24h SLA）

- [ ] `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` §1.1.1 URL 更新
- [ ] 同上 §1.2.1
- [ ] 同上 §1.3.1
- [ ] 同上 §1.4.1

### 8.4 验证

- [ ] `grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/` 排除 v0.1 归档后零命中
- [ ] `git diff --stat -- docs/` 展示变更

---

## 9. 已知风险与缓解（实施时关注）

| 风险 | 关注点 | 缓解 |
|------|--------|------|
| R1 启动时序 | 联通 API 必须在所有 service init 完成后才有意义 | `tokio::sync::OnceCell` 缓存 + 1s 强制刷新 |
| R5 SSE 断连竞态 | timer 与 SSE 状态联动 | `useSourceHealth` 监听 SSE status |
| R6 emit 风暴 | 频繁触发 emit | cooldownMs 防抖 + console.error 吞失败 |
| R8 破坏性迁移 | 双路由期间 1 release 监控 | 旧路径 301 + 监控 404 数量 |
| R11 工作量膨胀 | 单 PR 完整提交（用户决策） | 8 个 commit 拆分（见 spec §11） |

---

## 10. 后续变更（Out of Scope 占位）

| 未来扩展 | 状态 | 说明 |
|----------|:----:|------|
| 圆点 click → popover 详细状态 | 📋 占位 | OQ6 已决议不引入，v2 再议 |
| 历史活跃度图表 | 📋 占位 | proposal NG3 已声明 |
| 源消息速率统计（msg/s、p99） | 📋 占位 | proposal NG4 已声明 |
| 后端主动健康心跳 | 📋 占位 | proposal NG8 已声明 |
| 自定义 source | 📋 占位 | proposal NG5 已声明 |
| 跨 Tab 联动（StatusBar / TopBar） | 📋 占位 | proposal NG7 已声明 |
| 旧路径保留期延长 | 📋 占位 | proposal NG9 已声明 1 release |

---

## 11. 关联原型

- [01-wireframes.md](./01-wireframes.md) — 空间布局
- [02-interactions.md](./02-interactions.md) — 交互行为
- [03-styles.md](./03-styles.md) — 视觉 Token
- [04-states.md](./04-states.md) — 状态机
- [_shared/workbench-frame.md](./_shared/workbench-frame.md) — Workbench 公共框图
- [_shared/state-table-template.md](./_shared/state-table-template.md) — 状态表模板

---

**End of Handoff** — implementer 接收后请按 §6 验证清单逐项执行。
