# Proposal: 21-queue-platform — 队列平台 + 接入标准 + 多模块支持

> **路径**：`docs/specs/changes/21-queue-platform/proposal.md`
> **日期**: 2026-07-12 | **协调**: 16-bottom-panel-queue 批次 A 闭环后战略提炼 | **强依赖**: 无（mock-first 模式）
> **范围**: DELTA ONLY（前端多模块队列 + 接入标准，不实现 05 后端）
> **作者**: spec-writer (V9.3) | **下一步**: 用户审批 → spec-writer（撰写 spec.md）

---

## 1. Why

16-bottom-panel-queue 批次 A 全链路闭环（APPROVE 4.27/5.0，2026-07-12）验证了单模块任务队列设计模式（5 状态 emoji + 4 批量按钮 + 乐观更新 + SSE 兼容 + Zustand 双 store + persist），但**仅支持 task 单类型**。后续 09 模型下载、02 资产扫描、V2+ 视频转码 / AI 推理均需要类似能力。

**用户决策（2026-07-12）**：将 16 接入标准提炼为项目级标准，体系后续涉及任务的模块优先按任务队列形式接入。

**未来多模块需求**：
- 09-model-management **模型下载**（GB 级 / 进度条 / 速度 / ETA）— 强需求，最近期
- 02-asset-management **资产扫描 / 缩略图 / 哈希**（多文件后台）— 中需求
- 18-diagnostic-issues-api **诊断数据采集**（异步事件）— 中需求
- V2+ 视频转码 / ComfyUI 推理（长时间任务）— 强需求

---

## 2. What — 三大模块

### 模块 A: 队列接入标准（项目级）
- 产出 `docs/standards/queue-integration.md`（仿 module-integration.md v1.2）
- 5 段必含：核心设计模式 / 数据模型 / 状态机 / SSE 事件 / UI 组件
- 5 emoji + 4 批量按钮 + 乐观更新 + 11 actions + 7 invariants 标准化
- 后续 task 类模块必须按此标准接入

### 模块 B: 16 升级为多模块队列基座
- useQueueStore 抽象为 `GenericTask<TaskKind, TaskPayload>`
- SSE 事件按 module 命名空间（task.* / model.* / asset.* / diagnostic.*）
- 8 事件名扩展为 ~32 事件（4 module × 8 事件）
- BottomPanelQueueView 升级为多模块路由器（3 视图：按 module 分组 / 切换器 / 统一混合）
- useQueueSortStore 扩展为 `{module, sortBy, filter, groupBy}`（持久化）
- 11 actions 泛化为 17 actions（跨 4 module）

### 模块 C: 接入示例（验证标准）
- 09-model-management 模型下载任务接入 21 平台
- 18-diagnostic 数据采集任务接入 21 平台
- 2 个 change 队列消费方迁移 + Before/After 迁移报告

---

## 3. Capabilities（C1-C7，可验证）

| ID | 能力 | 验证 |
|----|------|------|
| **C1** | 队列接入标准文档（5 段 ≥ 400 行）| docs/standards/queue-integration.md 行数 + 章节数 |
| **C2** | 多模块数据模型（GenericTask + 4 Kind）| TypeScript 编译通过 + 单元测试 |
| **C3** | 多模块 SSE 兼容（4 module × 8 事件 = 32）| mock EventSource 测试 + 32 事件覆盖 |
| **C4** | 多模块 UI 视图（分组/切换/混合 3 模式）| Storybook 截图 + 视觉验收 |
| **C5** | 多模块持久化（4 module + sortBy + filter）| localStorage 单元测试 |
| **C6** | 09 模型下载接入 21 平台 | 09 队列组件渲染 5 状态 |
| **C7** | 18 诊断采集接入 21 平台 | 18 SSE 事件桥接到 21 |

---

## 4. Non-Goals

- **NG-1**：不实现 05 后端（前端多模块支持 + mock 模式）
- **NG-2**：不修改 12 / 15 / 18 / 19 等已 Accept 归档 change
- **NG-3**：不引入新依赖（保持 React 19 + Zustand 5 + shadcn/ui + EventSource）
- **NG-4**：不重构非任务类模块
- **NG-5**：不实现跨模块批量操作（暂停 task + 取消 model-download 是不同语义）

---

## 5. Impact

### 技术影响
- 16 `useQueueStore` 11 actions → 21 `useTaskPlatform` 17 actions（跨 4 module）
- 16 8 SSE 事件 → 21 32 事件（命名空间 + 桥接）
- 16 `BottomPanelQueueView` → 21 `TaskPlatformView`（多模块路由器）
- 09 + 18 接入改造（2 change 计划阶段集成）

### 业务影响
- 09 模型下载：用户可在 BottomPanel Queue Tab 看到下载进度 + 速度 + ETA
- 18 诊断采集：诊断事件自动出现在 Queue Tab
- V2+ 视频转码 / AI 推理：直接复用 21 平台（无新设计）

---

## 6. Out of Scope

- 05-task-queue 后端实现（5-7 天后端，按阶段 3 排期）
- 16 批次 B 4 任务（保持 [BLOCKED-05]）
- 跨 change 强类型桥接（09 / 18 通过 TaskKind 判别联合，不重写）
- V2+ 视频转码 / ComfyUI 推理模块（待 09 + 18 接入验证后立项）
- 队列平台版本迁移（V1 起步，V2 后续）
- 多用户协作（Phase 5+）
- 队列任务优先级持久化（仅 sortBy 持久化，priority 来自后端）

---

## 7. 依赖项

| 依赖 | 状态 | 阻塞? |
|------|------|------|
| 16-bottom-panel-queue 批次 A | ✅ Accept + Archive | 否 |
| 11-bottom-panel-shared Intake | ✅ 完成 | 否 |
| 09-model-management | 📐 Plan 完成 | 否（21 启用时 09 进入 Implement） |
| 18-diagnostic-issues-api | ✅ Accept + Archive | 否 |
| 05-task-queue | 📐 Plan（未启动 change）| 否（21 走 mock 模式） |

---

## 8. 风险评估

| # | 风险 | 等级 | 缓解 |
|---|------|:---:|------|
| 1 | 16 重构破坏 05 后端契约 | 🟡 中 | 16 批次 B 4 任务保持 [BLOCKED-05]；21 mock 模式不依赖 05 |
| 2 | 多模块 SSE 命名空间冲突 | 🟡 中 | module 前缀（task_* / model_* / asset_* / diag_*）+ 通用 task.* 桥接 |
| 3 | 09 + 18 接入工作量大 | 🟡 中 | 范围限定为接入示例（不重写 09 + 18 业务逻辑）|
| 4 | 21 拖延其他 change 进度 | 🟢 低 | 21 可与 09 Implement 并行（前端 mock 模式）|
| 5 | 状态机无法覆盖新场景 | 🟢 低 | GenericTask 联合类型 + module-specific 字段 |
| 6 | 持久化 key 冲突 | 🟢 低 | 命名空间 `amh-task-platform-{module}` |
| 7 | 性能（混合视图下 200 任务 + 50 下载）| 🟡 中 | 视图过滤 + 虚拟滚动（参考 12-logs react-virtuoso）|

---

## 9. 时序约束

```
🛑 铁律: 21 不依赖 05 后端（mock-first 模式可立即启）

16 Plan + DOC SYNC + Closure + Implement 批次 A + Review APPROVE 4.27/5.0 ✅
  ↓
21 Intake + Proposal（本阶段, 2026-07-12）
  ↓
用户审批 proposal → spec-writer 写 spec.md
  ↓
contract-writer 写 queue-integration.md 标准文档 + contracts/
  ↓
planner 写 design.md + tasks.md
  ↓
implementer 启模块 A + B + C
  ↓
reviewer 7 维度评审 → accept → archive
```

---

## 10. 估算

| 模块 | 任务 | 天数 |
|------|------|:---:|
| A 标准文档 | docs/standards/queue-integration.md（5 段）| 0.5 |
| B 多模块基座 | 10 store + 6 hook + 5 component + 11 validator + 3 api-client | 4-5 |
| C 接入示例 | 09 + 18 接入 + 迁移报告 | 1.5-2.5 |
| Review + DOC SYNC + Accept | 5 步机械验证 + 7 维度 | 1 |
| **合计** | **22-28 任务** | **~6-8 天** |

---

## 11. 替代方案对比

### 方案 A: 21 完整范围（推荐）
- 三大模块全做（标准 + 多模块基座 + 接入示例）
- **优势**: 一次到位 + 后续模块直接复用
- **劣势**: 周期长（6-8 天）+ 工作量大

### 方案 B: 21 仅标准文档（轻量）
- 仅做模块 A（队列接入标准，16 不升级）
- 后续 09 / 18 各自按标准独立接入
- **优势**: 周期短（0.5 天）+ 工作量小
- **劣势**: 多模块混用场景不解决（每个模块独立接入）

### 方案 C: 21 仅多模块基座（中等）
- 仅做模块 B（16 升级为多模块基座）
- 暂不做接入示例
- **优势**: 解决多模块混用核心问题
- **劣势**: 无标准文档 + 接入示例后续补

**建议**: **方案 A（完整三大模块）** — 一次到位，长期收益最大。9 / 18 接入示例（约 2 天）是验证标准的关键，没有接入验证的标准文档缺乏可执行性。

---

## 12. Spec 路径映射

| Capability | Spec 路径（spec 阶段产出）| 状态 |
|-----------|--------------------------|------|
| queue-platform-core | `specs/queue-platform-core/spec.md` | 待写（spec 阶段）|
| queue-integration-standard | `docs/standards/queue-integration.md` | 待写（contract 阶段）|
| 09-model-download-integration | `specs/09-model-download-integration/spec.md` | 待写 |
| 18-diagnostic-collect-integration | `specs/18-diagnostic-collect-integration/spec.md` | 待写 |

| 原型 | 路径 | 状态 |
|------|------|------|
| 多模块队列视图 | `prototypes/queue-platform-view.md` | 待写（spec 阶段）|

---

## 13. 关键决策

| # | 决策 | 理由 |
|---|------|------|
| **D1** | mock-first 模式（不依赖 05 后端）| 16 已验证模式，21 不阻塞 |
| **D2** | GenericTask<TaskKind, TaskPayload> 联合类型 | 4 module 共享 store + 差异化 payload |
| **D3** | 4 module 命名空间（task / model / asset / diagnostic）| 当前需求最明确，V2 扩展 |
| **D4** | 3 视图模式（按 module 分组 / 切换器 / 统一混合）| 用户场景多样性 |
| **D5** | 持久化 key 命名空间 `amh-task-platform-{module}` | 避免与 `amh-queue-filter` 冲突 |
| **D6** | 接入示例限定 09 + 18（不重写 09 + 18 业务逻辑）| scope 防护 |
| **D7** | 跨模块批量操作 NG（语义差异）| 暂停 task + 取消 model-download 不同 |
| **D8** | 复用 12-logs sse-bridge 10s 断线检测 + 自动重连 | 已验证模式 |

---

**作者**: spec-writer | **下一步**: 用户审批 proposal → spec-writer 撰写 spec.md
