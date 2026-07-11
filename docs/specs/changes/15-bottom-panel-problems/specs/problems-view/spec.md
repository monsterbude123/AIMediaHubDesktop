# Spec: 15-bottom-panel-problems — ProblemsView

> **Change**: 15-bottom-panel-problems | **Capability**: ProblemsView（BottomPanel 5 Tab 之「问题」Tab 真实实现）
> **阶段**: Spec | **日期**: 2026-07-09
> **协调 change**: 11-bottom-panel-shared（容器 + panelStore 已就位） | 12-bottom-panel-virtual（虚拟滚动可选用）
> **依赖**: 10-app-shell ✅ Accept · 07-diagnostic-feedback ✅ 归档 · panelStore 契约 ✅
> **技术栈**: React 19 + TypeScript 5 + Zustand 4 (persist) + Tailwind 4 + shadcn/ui
> **关联**: [proposal.md](../../proposal.md) · [10-app-shell/prototypes/bottom-panel.md（fig 5）](../../../10-app-shell/prototypes/bottom-panel.md) · [10-app-shell/contracts/api-contracts.md（panelStore）](../../../10-app-shell/contracts/api-contracts.md) · [07 归档 spec](../../../../archive/done/07-diagnostic-feedback/specs/c0-diagnostic-feedback/spec.md)

---

## 0. 背景速读

BottomPanel 容器（10-app-shell）已 Accept，「问题」Tab 当前为 `ProblemsPlaceholder`（仅一行静态文本）。
本 spec 将其替换为 `BottomPanelProblemsView`，渲染来自后端的诊断问题列表，**对接 07-diagnostic-feedback 已就位的能力**。同时与 StatusBar 的「🔴 N 个问题」联动：一键展开 + 切到此 Tab。

### 0.1 与 proposal 的一致性

本 spec 严格遵循 `proposal.md` 的 6C + 6NG 范围；BDD 场景聚焦于「问题 Tab 从占位 → 真实视图」这一**增量**。

### 0.2 复用关系（doc-map 查询确认）

| 复用项 | 来源 | 复用方式 |
|--------|------|----------|
| BottomPanel 容器 + 拖拽 + 折叠 | 10-app-shell | 不修改，按图 5 渲染 |
| `panelStore.setActiveBottomPanelTab('problems')` | 10-app-shell `panelStore` | 直接调用，TypeScript 强类型 |
| `layoutStore.toggleBottomPanel()` / `setBottomPanelHeight` | 10-app-shell `layoutStore` | StatusBar 联动 |
| 问题列表「列结构（级别 emoji + 描述 + 来源 + 时间）」 | 10-app-shell 原型图 5 | ASCII 线框一致 |
| 07 `FeedbackIncident` / `FeedbackBundle` 数据模型 | 07 归档 | 前端 API 类型推断 |
| 状态 toast 通知 | sonner（已集成） | 复制/导出反馈 |

### 0.3 关键前置风险（须由下游 contract-writer / planner 验证）

> 🛑 **API 端点就位状态待 contract-writer 验证**：proposal 列出的 4 个端点（`GET/DELETE/EXPORT`）在 `src-tauri/src/api/mod.rs`（[line 14-48](../../../specs/changes/10-app-shell/contracts/api-contracts.md)）当前**未注册**。07 归档的 4 个 spec 场景均未涉及 issues 后端 API。  
>
> 本 spec 假定这些端点**将由 11-bottom-panel-shared 或独立 backend change 实现并就位**（这是 11 影响面清单 L67-L70 标注的「间接受影响」点）。如果到 Contract 阶段仍未就位，本 change 必须**先确认 backend 就位**才能进入 Plan；否则冻结在 Spec 阶段等待。
>
> contract-writer 在本 change 的 contract.md 中须**显式复核**此状态。

---

## 1. In-Scope

| # | 能力 | 验证方式 |
|---|------|----------|
| C1 | 渲染问题列表：列=级别 emoji + 描述 + 来源 + 时间，倒序 | 组件测试（`ProblemsView.test.tsx`）|
| C2 | 级别过滤下拉（⚠️ Warning / 🔴 Error / ℹ️ Info + 全部），偏好持久化 | 组件 + Zustand persist 测试 |
| C3 | 批量操作工具栏（清除已解决 / 复制选中 / 导出诊断包），调用 07 API | 组件 + API mock 测试 |
| C4 | StatusBar「🔴 N 个问题」联动 → 展开 + 切到 problems Tab | E2E |
| C5 | 空数据状态（✅ "未检测到问题"） | 视觉/组件测试 |
| C6 | 调用 07/11 已有的 `GET/DELETE/EXPORT` 端点（mock 后端） | 集成测试（Mock Service Worker）|
| C7 | 与 panelStore 强类型集成（TypeScript discriminated union 校验） | tsc strict 编译通过 |

---

## 2. Out-of-Scope（明确不做的检查项）

> 🛑 **本节是 spec 的硬约束**，下游 contract-writer / planner / implementer / reviewer 不得越界。

| # | 不做项 | 理由 | 推迟到 |
|---|--------|------|--------|
| OOS-1 | 后端 issues API 实现 | 11-bottom-panel-shared / 独立 backend change 职责 | 等 backend 就位 |
| OOS-2 | 实时通知 / SSE 订阅新 issue | 07 范围内已废弃，复用刷新按钮 + 定时轮询 | V2 |
| OOS-3 | 问题优先级排序 | 默认时间倒序即可 | V2 |
| OOS-4 | 问题编辑/状态修改 | 07 数据模型无此字段；只读视图 | 07 V2 |
| OOS-5 | 问题搜索 | 列表量级 < 1000，过滤已覆盖 | V2 |
| OOS-6 | 虚拟滚动（react-window 集成）| 12-bottom-panel-virtual 范围，本 spec 用原生 table 即可 | 12 |
| OOS-7 | 国际化（i18n）| 文案硬编码中文 | V2 接入 react-i18next |
| OOS-8 | 移动端专属交互（手势下拉刷新）| 10 layoutStore.isMobile 模式下 BottomPanel no-op | V2 |
| OOS-9 | 自定义列排序（按列点击排序）| 默认时间倒序 + 级别过滤 | V2 |
| OOS-10 | 问题详情侧边栏 / 跳转来源 | 列表内 hover 显示完整 stack，详情 v2 议 | V2 |

---

## 3. BDD Scenarios

> **约束**：本 spec 写**增量** BDD 场景（DELTA ONLY）。10-app-shell 已有的 BottomPanel 容器 BDD 场景不在此重复。

### S1: activeTab='problems' → 渲染 ProblemsView + 拉取数据

```
Given 用户已展开 BottomPanel（layoutStore.bottomPanelOpen === true）
  And  panelStore.activeBottomPanelTab === 'problems'
  And  API 客户端配置为 MSW 拦截模式
When  BottomPanelContent 渲染 activeTab === 'problems' 分支
Then  渲染 <BottomPanelProblemsView />（不渲染 <ProblemsPlaceholder />）
  And  useProblemsData() hook 触发 GET /api/diagnostics/issues
  And  加载期间显示 <ProblemsSkeleton />（5 行 shimmer 骨架）
  And  加载完成显示 <ProblemsTable data={issues} />，按 timestamp 倒序
  And  控制台无 React 警告（key、unmount 等）
```

### S2: 用户选择 level=Error 过滤 → 列表筛选 + 偏好持久化

```
Given ProblemsView 已渲染 + 列表含 3 条 (1 Error + 1 Warning + 1 Info)
  And  useProblemsFilterStore.filter === 'all'（默认值，localStorage 未设置）
When  用户点击级别过滤下拉 → 选中 "🔴 Error"
Then  列表仅显示 1 条 Error 项（Warning/Info 隐藏）
  And  useProblemsFilterStore.filter === 'error'
  And  localStorage[amh.problems.filter] === 'error'（Zustand persist 同步写入）
  And  工具栏出现「已过滤: Error」徽章 + 「清除」按钮
When  用户刷新页面（F5）
Then  useProblemsFilterStore 从 localStorage 恢复 filter='error'
  And  列表初始渲染即仅显示 Error 项（不闪烁显示全部）
```

### S3: 用户点击 StatusBar「🔴 N 个问题」→ 自动展开 + 切到 problems

```
Given StatusBar 已渲染 + diagnostic-count 订阅显示 "🔴 3 个问题"
  And  layoutStore.bottomPanelOpen === false（折叠）
  And  panelStore.activeBottomPanelTab === 'logs'（上次活跃 Tab）
When  用户点击 StatusBar 的 "🔴 3 个问题" 按钮
Then  layoutStore.bottomPanelOpen === true（展开）
  And  panelStore.activeBottomPanelTab === 'problems'（切到问题 Tab）
  And  layoutStore.bottomPanelHeight 保持上次值（默认 200px，不重置）
  And  BottomPanel slide-up 动画 200ms（ease-out）
  And  BottomPanelProblemsView 立即拉取 GET /api/diagnostics/issues
When  用户再次点击 StatusBar 的 "🔴 3 个问题" 按钮
Then  layoutStore.bottomPanelOpen === false（折叠）
  And  panelStore.activeBottomPanelTab 保持 'problems'（不切回 logs）
```

### S4: 用户点击「清除已解决」→ 批量 DELETE

```
Given ProblemsView 渲染 + 列表含 5 条（2 resolved + 3 unresolved）
  And  useProblemsFilterStore.filter === 'all'
When  用户点击工具栏「清除已解决」按钮
Then  弹出 sonner confirm 对话框 "确认清除 2 条已解决问题？"
When  用户点击「确认」
Then  调用 DELETE /api/diagnostics/issues?resolved=true
  And  成功响应（200 OK, { deleted: 2 }）→ 列表刷新（GET /api/diagnostics/issues 重新拉取）
  And  列表移除 2 条 resolved 项，保留 3 条 unresolved
  And  sonner toast.success "已清除 2 条问题"
When  用户点击「取消」
Then  不发请求，列表保持原状
When  DELETE 失败（500/网络错误）
Then  sonner toast.error "清除失败：{message}"
  And  列表保持原状（不回滚乐观更新——本版本无乐观更新）
```

### S5: 无问题 → 显示空状态

```
Given API 返回 GET /api/diagnostics/issues → { issues: [] }
When  ProblemsView 渲染
Then  渲染 <ProblemsEmptyState />
  And  显示 "✅ 未检测到问题" + 副文案 "应用运行正常"
  And  StatusBar 的 diagnostic-count === 0，显示 "🟢 无问题"（绿色）
  And  工具栏「清除已解决」/「导出诊断包」按钮禁用
```

### S6: 用户点击「导出诊断包」→ 下载 ZIP

```
Given ProblemsView 渲染 + 列表 ≥ 1 条
When  用户点击工具栏「导出诊断包」按钮
Then  调用 GET /api/diagnostics/export → 后端返回 application/zip (blob)
  And  触发浏览器下载，文件名 `amh-diagnostic-{YYYYMMDD-HHmmss}.zip`
  And  sonner toast.success "诊断包已下载"
When  GET 失败
Then  sonner toast.error "导出失败：{message}"
```

### S7: 多选 + 复制选中（增量需求，proposal C3 子项）

```
Given ProblemsView 渲染 + 列表 5 条
When  用户勾选 2 条（checkbox）
Then  工具栏出现「已选 2 项」徽章 + 「复制选中」按钮启用
When  用户点击「复制选中」
Then  序列化 2 条问题为 Markdown 文本（与 07 serializeBundleToText 风格一致）
  And  navigator.clipboard.writeText(text) 写入剪贴板
  And  sonner toast.success "已复制 2 条问题到剪贴板"
When  navigator.clipboard 不可用（旧浏览器/非 HTTPS）
Then  降级为 <textarea> 全选提示用户手动复制 + sonner toast.warning "请手动复制"
```

---

## 4. Invariants

### I1: 问题列表默认按 timestamp 倒序

```
API 响应顺序: 后端按 created_at DESC 返回（待 backend 确认）
前端降级: 若后端未保证顺序，useProblemsData() 内 useMemo 对 results 按 timestamp DESC 排序
展示顺序: 列表第一项 = 最新 issue，最后一项 = 最旧 issue
过滤交互: 过滤不影响顺序（先过滤后排序 = 先排序后过滤均可，最终顺序一致）
```

**验证**：组件测试断言 `data[0].timestamp >= data[1].timestamp >= ...`

### I2: 级别过滤偏好 key=`amh.problems.filter` 持久化

```
useProblemsFilterStore 配置:
  - name: 'amh-problems-filter'（Zustand persist 内部 storage name）
  - storage: localStorage
  - partialize: 只持久化 filter 字段（不持久化临时 UI 状态）
  - 默认值: 'all'（首次访问 / localStorage 清除后）

localStorage 实际键:
  - 完整 key: amh-problems-filter（zustand persist 默认格式）
  - 提案中写的 amh.problems.filter 是概念性 key，存储 key 由 persist 机制决定

值域: 'all' | 'error' | 'warning' | 'info'（Zustand persist 不做 enum 校验）
迁移: 读取时 if (!['all','error','warning','info'].includes(parsed)) → 降级为 'all'
```

**验证**：组件测试 + 持久化测试（清空 localStorage → 渲染 → 检查写入；模拟 localStorage 注入非法值 → 渲染 → 检查降级）

### I3: StatusBar 问题计数与 API 返回的问题数严格同步

```
订阅源: useProblemsData() 返回的 issues.length（去 resolved 后的有效问题数）
显示:
  - 0 个 → "🟢 无问题"（绿色，前缀圆点 bg-green-500）
  - 1~9 个 → "🔴 N 个问题"（红色，前缀 🔴 emoji）
  - ≥ 10 个 → "🔴 9+ 个问题"（仅显示个位数 + +，避免过宽）
联动点击: 同 S3（toggleBottomPanel + setActiveBottomPanelTab）
刷新策略: 30 秒轮询一次（useProblemsData refetchInterval）+ 手动「刷新」按钮触发即时刷新
去抖: 拉取失败重试 1 次后停止，避免无谓请求
```

**验证**：组件测试 mock GET /api/diagnostics/issues 改变返回值 → 断言 StatusBar 文案同步更新（使用 waitFor）

### I4: 列表渲染使用稳定 key，禁用 array index

```
key 字段: issue.id（后端返回的 UUID/数字 ID）
禁用: key={index}、key={Math.random()}
原因: 过滤切换 / 批量删除 / 排序变化时，index 变化导致 React 重建整行，性能差 + 状态丢失
影响: ProblemsTable 的 <tr> 全部使用 key={issue.id}
```

**验证**：组件测试渲染后 grep 源码确认无 `key={index}`；DOM 检查 `<tr>` 的 key prop（通过 test-id 间接验证）

### I5: 过滤 store 不可被外部直接 setState 绕开验证

```
useProblemsFilterStore.setFilter 内部:
  1. 校验 value ∈ ['all', 'error', 'warning', 'info']
  2. 非法值 → console.warn + 不更新 state
  3. 合法值 → setState + 触发 persist
组件调用: 只通过 setFilter('error')，不直接 setState({ filter: 'hacker' })
```

**验证**：单元测试调用 setFilter('hacker') → 断言 state.filter 仍为 'all' + console.warn 被 spy 调用

---

## 5. E2E Scenarios

### E1: 启动应用 → 模拟触发 issue → BottomPanel 切到 problems → 看到问题

```
1. 启动完整应用（pnpm dev / cargo tauri dev）
2. 通过 mock backend（MSW）预设 3 条 issue 到 GET /api/diagnostics/issues
3. ✅ 启动后 StatusBar 显示 "🔴 3 个问题"
4. 点击 StatusBar 的 "🔴 3 个问题" 按钮
5. ✅ BottomPanel slide-up 展开，高度 200px
6. ✅ BottomPanel TabBar 高亮 "问题" Tab
7. ✅ 列表显示 3 条问题（倒序：最新在前）
8. ✅ 列表首列 emoji：1 个 🔴 + 1 个 ⚠️ + 1 个 ℹ️
9. 截图存档 → docs/specs/changes/15-bottom-panel-problems/e2e-screenshots/E1-default-view.png
```

### E2: StatusBar 联动完整路径（折叠→展开+切 Tab→再次点击折叠）

```
1. 启动应用（同 E1 预设）
2. 初始：BottomPanel 折叠（bottomPanelOpen=false），activeTab=logs
3. 截图：E2-1-collapsed.png
4. 点击 StatusBar "🔴 3 个问题"
5. ✅ BottomPanel 展开 + activeTab=problems
6. 截图：E2-2-expanded-problems.png
7. 再次点击 StatusBar "🔴 3 个问题"
8. ✅ BottomPanel 折叠（activeTab 保持 problems）
9. 截图：E2-3-collapsed-again.png
10. 验证：三次状态切换无 console error，动画流畅
```

### E3: 过滤 + 批量清除 + 导出全流程

```
1. 启动应用，预设 5 条 issue（2 resolved + 3 unresolved，3 个不同级别）
2. 展开 BottomPanel 切到 problems（点击 StatusBar）
3. 截图：E3-1-default-5-issues.png
4. 过滤下拉选 "Error" → 列表筛至 1 条
5. 截图：E3-2-filtered-error.png
6. 切换回 "全部" → 5 条恢复
7. 勾选 2 条 resolved → 工具栏出现「已选 2 项」+「复制选中」启用
8. 点击「复制选中」→ 剪贴板含 Markdown 文本（验证：粘贴到文本编辑器）
9. 点击「清除已解决」→ 弹确认 → 点确认
10. ✅ 列表变为 3 条（仅 unresolved）
11. ✅ sonner toast "已清除 2 条问题"
12. 截图：E3-3-after-clear.png
13. 点击「导出诊断包」→ 浏览器下载 amh-diagnostic-{ts}.zip
14. ✅ sonner toast "诊断包已下载"
15. 解压 ZIP → 验证含 meta.json + incidents.json
16. 截图：E3-4-export-success.png
17. 验证：全流程无 console error，E2E 总耗时 < 5s
```

### E4（可选）: 持久化 + 刷新恢复

```
1. 启动应用，设置过滤为 "Error"，localStorage[amh-problems-filter] 已写入
2. 关闭应用（Ctrl+C）
3. 重启应用
4. 展开 BottomPanel 切到 problems
5. ✅ 过滤自动恢复为 "Error"，列表筛至 Error 项
6. 验证：刷新页面（F5）后过滤依然保持
```

---

## 6. Acceptance Criteria

### 6.1 功能验收（必须全部通过）

| # | 标准 | 验证手段 |
|---|------|----------|
| AC-1 | `BottomPanelProblemsView` 替换 `ProblemsPlaceholder`，无回归 | grep 源码 `ProblemsPlaceholder` 出现次数 === 0 |
| AC-2 | 列表按 timestamp 倒序 | 单元测试 S1 + I1 |
| AC-3 | 级别过滤 4 选项（all/error/warning/info） + 偏好持久化 | 单元测试 S2 + I2 + I5 |
| AC-4 | StatusBar 联动：点击计数 → 展开 + 切到 problems + 再次点击折叠 | E2E S3 + E2 |
| AC-5 | 批量清除已解决（带确认对话框）| 单元测试 S4 |
| AC-6 | 复制选中（Markdown 格式 + 剪贴板 API）| 单元测试 S7 |
| AC-7 | 导出诊断包（ZIP 下载，文件名含时间戳）| 单元测试 S6 + E3 |
| AC-8 | 空数据空状态 + 计数 0 显示绿色 | 单元测试 S5 + I3 |
| AC-9 | 列表渲染用稳定 key=`issue.id` | 源码检查 I4 |
| AC-10 | 错误处理：所有 API 失败均有 sonner toast.error，不静默失败 | 组件测试断言 |
| AC-11 | TypeScript strict 编译通过（`tsc --noEmit` exit 0） | CI |
| AC-12 | ESLint 0 error / 0 warning | CI |
| AC-13 | 单元测试覆盖率 ≥ 80%（lines + branches）| vitest --coverage |
| AC-14 | E2E 3 个场景全部通过 | Playwright / 自定义 e2e runner |

### 6.2 性能预算

| 指标 | 阈值 |
|------|------|
| 首次渲染（首屏问题列表）| < 100ms（10 条数据）|
| 过滤切换响应 | < 16ms（1 帧）|
| 列表滚动（1000 条，无虚拟滚动）| 60fps（Chromium DevTools 验证）|
| 批量清除 API 往返 | < 500ms（mock 后端）|
| 导出 ZIP 下载 | < 2s（mock 后端 100KB）|
| 包体积增量 | +12KB gzip（gzip 后体积）|

### 6.3 安全/隐私

| # | 标准 |
|---|------|
| SEC-1 | 列表不展示任何 token / api_key / Cookie / Authorization header（07 I3 白名单）|
| SEC-2 | 导出 ZIP 不含敏感字段（同上）|
| SEC-3 | 复制选中时，Markdown 文本脱敏（07 I3）|
| SEC-4 | 不在前端 console.log 任何 issue 详情（仅记录 incident_count）|

### 6.4 一致性

| # | 标准 |
|---|------|
| CON-1 | 视觉与 10-app-shell/prototypes/bottom-panel.md 图 5 一致（列宽 / 颜色 / emoji）|
| CON-2 | TypeScript 类型与 10-app-shell/contracts/api-contracts.md 中 `BottomPanelTab` 联合类型严格一致 |
| CON-3 | Zustand store 命名遵循 10-app-shell 风格（`use<Domain>Store` + 局部 store 直接 `use<X>Store`）|
| CON-4 | 文件路径遵循 AGENTS.md §0.3（src/components/bottom-panel/, src/stores/）|

---

## 7. 数据契约（前端 TS 类型，对接后端 API）

> **约束**：本节类型仅供前端实现，**后端真实 schema 由 contract-writer 阶段在 contracts/ 落地**。此处的类型是 **proposal 假设的契约**，待后端实现后双向校准。

### 7.1 DiagnosticIssue

```typescript
// src/types/diagnostic.ts
export type IssueLevel = 'error' | 'warning' | 'info';
export type IssueSource = 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';

export interface DiagnosticIssue {
  /** 后端唯一 ID（UUID 或递增数字） */
  id: string;
  /** 问题等级 */
  level: IssueLevel;
  /** 用户可读描述（≤ 200 字符） */
  description: string;
  /** 来源标识 */
  source: IssueSource;
  /** ISO 8601 时间戳 */
  timestamp: string;
  /** 已解决标记（true = 不计入 StatusBar 计数） */
  resolved: boolean;
  /** 错误码（可选，后端业务码） */
  code?: number;
  /** 原始堆栈（可选，hover 显示） */
  stack?: string;
}
```

### 7.2 API Response Shapes

```typescript
// GET /api/diagnostics/issues
interface GetIssuesResponse {
  issues: DiagnosticIssue[];
  total: number;          // 过滤前总数
  unresolved: number;     // 未解决数（StatusBar 计数来源）
}

// DELETE /api/diagnostics/issues/{id}
interface DeleteIssueResponse {
  deleted: 1;
}

// DELETE /api/diagnostics/issues?resolved=true
interface DeleteResolvedResponse {
  deleted: number;        // 实际清除数
}

// GET /api/diagnostics/export
// Response: application/zip binary blob
// Headers: Content-Disposition: attachment; filename="amh-diagnostic-{ts}.zip"
```

### 7.3 Store 契约

```typescript
// src/stores/problemsFilterStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type IssueLevelFilter = 'all' | IssueLevel;

interface ProblemsFilterState {
  filter: IssueLevelFilter;
  setFilter: (value: IssueLevelFilter) => void;
  reset: () => void;
}

export const useProblemsFilterStore = create<ProblemsFilterState>()(
  persist(
    (set) => ({
      filter: 'all',
      setFilter: (value) => {
        if (!['all', 'error', 'warning', 'info'].includes(value)) {
          console.warn('[problemsFilterStore] invalid filter value:', value);
          return;
        }
        set({ filter: value });
      },
      reset: () => set({ filter: 'all' }),
    }),
    {
      name: 'amh-problems-filter',
      partialize: (state) => ({ filter: state.filter }),
    }
  )
);
```

```typescript
// src/hooks/useProblemsData.ts
import { useQuery } from '@tanstack/react-query';  // 已在 02 集成
import { apiClient } from '@/shared/api-client';

export function useProblemsData() {
  return useQuery({
    queryKey: ['diagnostic', 'issues'],
    queryFn: async () => {
      const res = await apiClient.get<GetIssuesResponse>('/api/diagnostics/issues');
      return res.data;
    },
    refetchInterval: 30_000,  // 30s 轮询（I3）
    staleTime: 10_000,
  });
}
```

---

## 8. 组件结构（实现参考）

```
src/components/bottom-panel/
├── BottomPanelProblemsView.tsx     # 主容器：toolbar + table
├── ProblemsTable.tsx                # 列表渲染（行 = ProblemRow）
├── ProblemRow.tsx                   # 单行：emoji + 描述 + 来源 + 时间 + checkbox
├── ProblemsFilter.tsx               # 级别过滤下拉
├── ProblemsToolbar.tsx              # 清除/复制/导出按钮组
├── ProblemsSkeleton.tsx             # 加载骨架
├── ProblemsEmptyState.tsx           # 空状态
└── __tests__/
    ├── BottomPanelProblemsView.test.tsx
    ├── ProblemsTable.test.tsx
    ├── ProblemsFilter.test.tsx
    └── useProblemsFilterStore.test.ts

src/stores/
└── problemsFilterStore.ts           # Zustand + persist

src/hooks/
└── useProblemsData.ts               # @tanstack/react-query 封装
```

**修改点**（最小侵入）：

| 文件 | 改动 |
|------|------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行：`<ProblemsPlaceholder />` → `<BottomPanelProblemsView />`（移除本地 `ProblemsPlaceholder` 函数）|
| `src/components/layout/StatusBar.tsx` | 新增：导入 `useProblemsData` + `usePanelStore` + `useLayoutStore`，新增「🔴 N 个问题」按钮 + 联动 onClick 处理器 |
| `src/types/workbench.ts` | 0 行（`BottomPanelTab` 已含 `'problems'`）|

---

## 9. 风险与缓解

| 风险 | 等级 | 缓解 |
|------|------|------|
| **🛑 backend API 未就位** | HIGH | 已在 §0.3 标注。contract-writer 必须先确认；否则冻结。 |
| StatusBar 联动动画抖动 | LOW | `useLayoutStore.toggleBottomPanel()` 已有 200ms ease-out 动画（10 BDD S6）|
| 列表 1000+ 条卡顿 | LOW | proposal 已声明量级 < 1000；V2 接 12 虚拟滚动 |
| Zustand persist SSR 兼容 | LOW | Tauri WebView 无 SSR 场景 |
| MSW mock 失同步（API 变更）| MEDIUM | 集成测试用 MSW handlers，contract 变化时 MSW 一并更新 |
| 复选框 + 过滤组合状态复杂 | LOW | useState 本地维护 selectedIds，不入 store |
| 导出 ZIP 大文件阻塞 UI | MEDIUM | 用 `<a download>` + 浏览器原生下载，不在主线程解析 |

---

## 10. 移交清单（下游 contract-writer / planner 必读）

### 10.1 contract-writer 必做

| # | 必做 |
|---|------|
| CR-1 | 确认 §0.3 标注的 4 个 API 端点已实现并就位（关键路径）|
| CR-2 | 在 `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` 落地 §7 的类型定义 |
| CR-3 | 与后端实现者对齐 `DiagnosticIssue` 字段（如 `resolved` 是否在 GET 响应中，或需要单独 endpoint）|
| CR-4 | 与后端实现者对齐导出 ZIP 的内部结构（meta.json + incidents.json？）|
| CR-5 | 编写 contract test 骨架（5 用例起步：get/delete/export/filter 持久化/store 校验）|

### 10.2 planner 必做

| # | 必做 |
|---|------|
| PL-1 | TDD 任务拆分：T0 测试骨架 → T1 类型 → T2 store → T3 hook → T4 组件 → T5 集成 → T6 E2E |
| PL-2 | 风险评估：backend 状态需在 Plan 阶段再次确认 |
| PL-3 | 文件改动清单（最小侵入原则）：仅 BottomPanelContent.tsx 1 行 + StatusBar.tsx 新增按钮 + 8 个新文件 |

### 10.3 implementer 必做

| # | 必做 |
|---|------|
| IM-1 | 严格按 §8 组件结构组织文件 |
| IM-2 | 使用现有 `@tanstack/react-query`（已在 02 集成），不引入新依赖 |
| IM-3 | 复用现有 `sonner` toast，不引入新通知库 |
| IM-4 | 复用现有 `usePanelStore` / `useLayoutStore`，不绕过 |
| IM-5 | 遵循 ponytail 规则：不写未用代码；用现有 logger 而非 console.log |

### 10.4 reviewer 必做

| # | 必做 |
|---|------|
| RV-1 | 6C+6NG 全部 PASS |
| RV-2 | 14 个 AC 全部 PASS |
| RV-3 | 5 个 Invariants 全部 PASS |
| RV-4 | 3 个 E2E 场景全部 PASS |
| RV-5 | 视觉与 10-app-shell/prototypes/bottom-panel.md 图 5 一致 |
| RV-6 | 安全 4 项（SEC-1~4）全部 PASS |

---

## 11. 测试覆盖矩阵

### 11.1 BDD 矩阵（7 scenarios × 验证手段）

| Scenario | 单元测试 | 集成测试 | E2E |
|----------|:---:|:---:|:---:|
| S1 渲染+拉取 | ✅ | ✅ | E1 |
| S2 过滤+持久化 | ✅ | — | E4 |
| S3 StatusBar 联动 | ✅ | — | E2 |
| S4 批量清除 | ✅ | ✅ | E3 |
| S5 空状态 | ✅ | — | — |
| S6 导出 ZIP | ✅ | ✅ | E3 |
| S7 复制选中 | ✅ | — | E3 |

### 11.2 Invariant 矩阵（5 invariants × 验证手段）

| Invariant | 单元测试 | 静态检查 | 手动验证 |
|-----------|:---:|:---:|:---:|
| I1 倒序 | ✅ | — | — |
| I2 持久化 | ✅ | — | E4 |
| I3 计数同步 | ✅ | — | E1 |
| I4 稳定 key | — | ✅ (grep) | — |
| I5 setState 校验 | ✅ | — | — |

---

## 12. 里程碑

| 阶段 | 交付物 | 状态 |
|------|--------|:--:|
| Proposal | proposal.md | ✅ Approved |
| Spec | spec.md（本文件） | ✅ 完成（本产出）|
| Contract | contracts/api-contracts.md + contract test 骨架 | ⏳ 待 contract-writer（须先确认 backend 状态）|
| Plan | design.md + tasks.md | ⏳ 待 planner |
| Code | 8 个新文件 + 2 个修改 | ⏳ 待 implementer |
| Review | acceptance-scorecard.md | ⏳ 待 reviewer |

---

## 13. 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-09 | 初稿 — 基于 proposal.md 撰写，DELTA 增量 BDD/Invariants/E2E | spec-writer (AI) |
