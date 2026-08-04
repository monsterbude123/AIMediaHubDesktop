---
layer: fact
---

# AIGC Media Hub v3 — 系统级需求规格

> 版本: v3.0.0-alpha.28
> 最后更新: 2026-07-25
> 合并引擎: spec-merge.py (fullstack4TraeV10)

---

## Requirements
### Requirement: REQ-01 — AppShell 布局容器

DesktopShell 必须渲染完整的 IDE 风格五区域布局（TitleBar/ActivityBar/Sidebar/ContentArea/StatusBar），并在无注册模块时正常降级。

**来源**: 00-01-foundation

#### Scenario: 首次加载显示完整布局
- GIVEN 用户首次打开应用
- WHEN DesktopShell 组件挂载
- THEN 显示 TitleBar（含产品名 + 版本号）
- AND 显示 ActivityBar（含已注册模块图标列表）
- AND 显示 Sidebar（默认显示第一个模块导航）
- AND 显示 ContentArea（默认显示 WelcomePage）
- AND 显示 StatusBar（含连接状态指示器）

#### Scenario: 无注册模块时的空态
- GIVEN moduleRegistry 为空数组
- WHEN DesktopShell 渲染
- THEN ActivityBar 显示空态（无模块图标）
- AND ContentArea 仍显示 WelcomePage
- AND StatusBar 正常显示连接状态


### Requirement: REQ-02 — 模块切换

用户可通过 ActivityBar 图标点击或 ⌘1–⌘8 快捷键切换激活模块，UI 联动更新 ContentArea / Sidebar / 激活态样式 / URL。

**来源**: 00-01-foundation

#### Scenario: 点击 ActivityBar 图标切换到目标模块
- GIVEN 用户当前在 WelcomePage
- WHEN 点击 ActivityBar 中"资产管理"图标
- THEN ContentArea 从 WelcomePage 切换到资产管理页面
- AND Sidebar 更新为资产管理的导航菜单
- AND 对应图标变为激活态样式（active）
- AND URL 更新为 `/plugins/assets`

#### Scenario: 快捷键切换模块
- GIVEN 模块 1–8 已注册
- WHEN 用户按下 ⌘1
- THEN 切换到第 1 个模块
- WHEN 用户按下 ⌘2～⌘8
- THEN 分别切换到对应模块
- WHEN 用户按下 ⌘9
- THEN 无变化（无第 9 个模块）


### Requirement: REQ-03 — 欢迎页

WelcomePage 在无激活模块时展示快速操作入口、最近打开记录和快捷键提示，覆盖有记录/无记录/加载中三态。

**来源**: 00-01-foundation

#### Scenario: 默认显示快速操作和最近打开
- GIVEN 用户有最近打开记录（≤ 5 条）
- WHEN WelcomePage 首次渲染
- THEN 显示 WelcomeHeader（产品名 + 版本徽标）
- AND 显示 QuickActionCard 2×2 Grid（4 张卡片）
- AND 显示 RecentItemsList（最多 5 项）
- AND 显示 QuickStartTips（3 条快捷键提示）

#### Scenario: 无最近打开记录
- GIVEN 用户无最近打开记录
- WHEN WelcomePage 渲染
- THEN RecentItemsList 区域隐藏（不显示空占位）

#### Scenario: 最近打开加载中
- GIVEN 最近打开数据正在请求
- WHEN WelcomePage 渲染
- THEN RecentItemsList 显示骨架屏（loading skeleton）


### Requirement: REQ-04 — 连接状态监控

StatusBar 内 ConnectionStatus 每 10s poll `/api/v1/health`，根据响应显示绿/黄/红三态并触发对应 toast 通知。

**来源**: 00-01-foundation

#### Scenario: 后端健康检查正常
- GIVEN `GET /api/v1/health` 返回 `status: "ok"`
- WHEN ConnectionStatus 组件渲染
- THEN 显示绿色状态点 + "已连接"文字

#### Scenario: 后端降级运行
- GIVEN `GET /api/v1/health` 返回 `status: "degraded"`
- WHEN ConnectionStatus 检测到降级
- THEN 显示黄色状态点 + "降级运行"文字
- AND 弹出 toast 通知

#### Scenario: 后端离线
- GIVEN `GET /api/v1/health` 请求超时或失败
- WHEN ConnectionStatus 检测到离线
- THEN 显示红色状态点 + "已断开"文字
- AND 弹出 toast 错误通知


### Requirement: REQ-05 — 注册表空态兜底

moduleRegistry 加载失败时，ContentArea 显示 EmptyState 并提供重新加载能力，其余 UI 区域不受影响。

**来源**: 00-01-foundation

#### Scenario: 模块注册表加载失败
- GIVEN moduleRegistry 请求返回错误
- WHEN DesktopShell 渲染
- THEN ContentArea 显示 EmptyState（TriangleAlert 图标 + "暂无可用模块" + "重新加载"按钮）
- AND 其他 UI 区域（TitleBar / ActivityBar / StatusBar）正常渲染

---


### Requirement: REQ-DIAG-01 — 诊断面板渲染

诊断面板（DiagnosticView）首次挂载时必须完整渲染所有核心区块，且各区块间布局独立、互不影响。

#### Scenario: 首次打开诊断面板

- **GIVEN** 用户首次导航到诊断页面
- **WHEN** DiagnosticView 组件挂载
- **THEN** 显示 DiagnosticHealthGrid（6 张健康卡片）
- **AND** 显示 RealTimeMetrics（4 列实时指标：CPU / 内存 / GPU / 网络）
- **AND** 显示 DiagnosticRightPanel（问题详情面板）
- **AND** 显示 DiagnosticBottomTab（3 个标签页：日志 / 问题 / 事件）

#### Scenario: 诊断面板响应式布局

- **GIVEN** 视口宽度 < 768px
- **WHEN** DiagnosticView 渲染
- **THEN** HealthGrid 从 3×2 变为 2×3 或单列
- **AND** RightPanel 折叠为底部抽屉
- **AND** BottomTab 标签文字收缩为仅图标


### Requirement: REQ-DIAG-02 — 源健康监控

useSourceHealth 定时扫描 10 个数据源，动态反馈各源健康状态（活跃 / 沉寂 / 启动失败），并在异常时触发诊断告警。

#### Scenario: 所有源健康正常

- **GIVEN** 所有 10 个数据源 SEEN 日志在阈值内到达
- **WHEN** useSourceHealth 执行周期扫描
- **THEN** 所有 HealthCard 显示 `normal` 状态（绿色圆点）
- **AND** HealthGrid 汇总状态为「系统正常」

#### Scenario: 部分源降级

- **GIVEN** AI 服务源超时未返回，其余 9 个正常
- **WHEN** 扫描检测到 AI 服务 `lastSeenAt` 超过 `sourceHealthThresholdMs`
- **THEN** AI 服务 HealthCard 显示 `warning` 状态（黄色圆点）
- **AND** HealthGrid 汇总状态为「部分降级」
- **AND** RightPanel 显示对应问题的 6 属性详情

#### Scenario: 源离线（启动失败）

- **GIVEN** 存储挂载源在初始化时返回错误
- **WHEN** 扫描检测到存储挂载状态为启动失败
- **THEN** 对应 HealthCard 显示 `error` 状态（红色圆点）
- **AND** emit_diagnostic_issue 触发 `source=scanner` 级别 `error` 的诊断问题

#### Scenario: SSE 断开时暂停扫描

- **GIVEN** SSE 日志流意外断开
- **WHEN** useSourceHealth 检测到 SSE 断开事件
- **THEN** 周期 timer 自动暂停
- **AND** 所有 HealthCard 状态冻结在当前值
- **AND** 不触发沉寂误报


### Requirement: REQ-DIAG-03 — 诊断问题管理

诊断问题 API 提供完整的 CRUD 能力：列表查询（6 筛选维度）、单条删除（幂等）、批量清理已解决。

#### Scenario: 查看问题列表

- **GIVEN** 系统 `diagnostic_issues` 表中有 3 条记录
- **WHEN** 用户在 BottomTab 点击「问题」标签
- **THEN** 调用 `GET /api/diagnostics/issues` 返回 `{ issues: [...], total: 3, unresolved: N }`
- **AND** 问题列表按 `created_at DESC` 排序渲染
- **AND** 每条显示 level 图标 + source 来源 + description 摘要 + timestamp 时间

#### Scenario: 按级别和来源筛选

- **GIVEN** 系统有 2 条 error + 3 条 warning + 1 条 info
- **WHEN** 用户选择筛选条件 `level=error&source=api`
- **THEN** 列表仅显示匹配的 issue 记录
- **AND** `total` 反映过滤后的计数

#### Scenario: 删除单个问题（幂等）

- **GIVEN** 用户点击某问题行的删除按钮
- **WHEN** `DELETE /api/diagnostics/issues/{id}` 调用成功
- **THEN** 响应 `{ success: true, data: { deleted: 1 } }`
- **AND** 前端乐观删除（UI 立即移除该行）
- **AND** 若请求失败则回滚恢复该行

#### Scenario: 重复删除返回 deleted:0

- **GIVEN** 问题 `id=abc` 已被删除
- **WHEN** 再次调用 `DELETE /api/diagnostics/issues/abc`
- **THEN** 响应 `{ success: true, data: { deleted: 0 } }`（幂等，不报 404/500）

#### Scenario: 清理已解决问题

- **GIVEN** 系统有 5 条问题（3 条 `resolved=true` + 2 条 `resolved=false`）
- **WHEN** 用户点击「清理已解决」触发 `DELETE /api/diagnostics/issues?resolved=true`
- **THEN** 响应 `{ deleted: 3 }`
- **AND** 列表仅剩 2 条活跃问题


### Requirement: REQ-DIAG-04 — 实时指标

RealTimeMetrics 组件以 4 列迷你进度条展示 CPU / 内存 / GPU / 网络实时数值，超阈值时变色告警。

#### Scenario: 指标正常范围

- **GIVEN** CPU 45% / 内存 60% / GPU 30% / 网络 2 MB/s
- **WHEN** RealTimeMetrics 渲染
- **THEN** 4 个 MetricCard 各显示进度条 + 数值标签
- **AND** 所有进度条颜色为绿色（正常范围）

#### Scenario: 指标超阈值触发告警

- **GIVEN** CPU 飙升至 92%（超过 80% 阈值）
- **WHEN** RealTimeMetrics 下一次更新周期到达
- **THEN** CPU MetricCard 进度条变为红色
- **AND** 触发 `emit_diagnostic_issue(level="warning", source="scanner", description="CPU usage exceeded 80%")`
- **AND** toast 弹出 warning 级别通知

#### Scenario: 指标数据不可用

- **GIVEN** 后端系统信息端点超时或返回错误
- **WHEN** RealTimeMetrics 获取数据失败
- **THEN** 4 列 MetricCard 显示「--」占位符
- **AND** 进度条置灰（gray 态）
- **AND** 不弹出错误 toast（静默降级）


### Requirement: REQ-DIAG-05 — 诊断导出

用户可通过导出功能将诊断数据打包为 ZIP 下载，包含结构化 JSON + 系统日志。

#### Scenario: 导出诊断报告

- **GIVEN** 用户点击诊断工具栏「导出」按钮
- **WHEN** `GET /api/diagnostics/export` 调用成功
- **THEN** 浏览器触发 ZIP 文件下载
- **AND** Content-Type 为 `application/zip`
- **AND** ZIP 包含 3 个文件：`meta.json` + `incidents.json` + `system.log`
- **AND** `meta.json` 包含导出时间戳、issue 总数等元信息
- **AND** `incidents.json` 包含所有 issue 完整列表
- **AND** `system.log` 为最近系统日志（≤ 1 MB 截断）

#### Scenario: 无 issue 时导出

- **GIVEN** 系统 `diagnostic_issues` 表为空
- **WHEN** 用户点击「导出」
- **THEN** ZIP 仍然生成
- **AND** `incidents.json` 内容为 `[]`
- **AND** `meta.json` 中 `issue_count: 0`


### Requirement: REQ-DIAG-06 — 环形缓冲与去重

诊断包环形缓冲区容量固定 20 条、3 秒去重窗口，防止内存泄漏和重复刷屏。

#### Scenario: 超过 20 条时 FIFO 覆盖

- **GIVEN** 环形缓冲区已满 20 条
- **WHEN** 第 21 条新诊断反馈产生
- **THEN** 最旧的一条（索引 0）被移除
- **AND** 新记录追加到队尾
- **AND** 缓冲区始终保持 20 条上限

#### Scenario: 3 秒内重复问题去重

- **GIVEN** `GET /api/tasks` 返回 500 错误在 t=0 时记录到缓冲区
- **WHEN** 同一 `GET:/api/tasks:500` 在 t=2 时再次触发
- **THEN** 不产生新记录（3 秒去重窗口内）
- **AND** 去重 Map 键为 `method:url:status`

#### Scenario: 去重 Map 上限保护

- **GIVEN** 去重 Map 达到 50 条上限
- **WHEN** 第 51 条新去重键产生
- **THEN** 最旧条目被逐出
- **AND** 去重 Map 始终保持 50 条上限（防止内存泄漏）

---

## Invariants

- **INV-DIAG-01**: diagnosticStore 环形缓冲上限恒为 20 — 超过时 FIFO 覆盖最旧记录，不可动态扩容
- **INV-DIAG-02**: 去重窗口恒为 3 秒 — 同一 `method:url:status` 在 3 秒内只记录一次
- **INV-DIAG-03**: `emit_diagnostic_issue()` 永不 panic — 所有 DB 写入走 `block_in_place` + 错误静默吞下（不阻断调用方主流程）
- **INV-DIAG-04**: `useSourceHealth` 扫描冷却恒为 30 秒 — 手动触发扫描后 30 秒内自动扫描不执行
- **INV-DIAG-05**: `DiagnosticHealthGrid` 始终渲染 6 张 HealthCard — 不受源数量变化影响（缺失源显示 gray 状态）
- **INV-DIAG-06**: `RealTimeMetrics` 始终渲染 4 列指标 — CPU / 内存 / GPU / 网络，列数不可变
- **INV-DIAG-07**: 导出 ZIP 至少含 `meta.json` + `incidents.json` + `system.log` — 三项缺一不可
- **INV-DIAG-08**: `DELETE /api/diagnostics/issues/{id}` 幂等 — 重复删除返回 `deleted: 0` 而非 404/500
- **INV-DIAG-09**: 前端不直接操作 SQLite — 所有诊断数据操作走 HTTP API（`/api/diagnostics/*`）
- **INV-DIAG-10**: ErrorBoundary 两层捕获 — 路由级 + 全局，阻止单组件崩溃导致白屏

---

## E2E 测试清单

- [⏳] **Playwright: E2E-D01** — 打开诊断页面 → HealthGrid 6 卡 + Metrics 4 列 + RightPanel + BottomTab 全部渲染
- [⏳] **Playwright: E2E-D02** — 点击 HealthCard → RightPanel 显示对应源的 6 属性详情
- [⏳] **Playwright: E2E-D03** — HealthCard normal / warning / error / gray 四态颜色正确渲染
- [⏳] **Playwright: E2E-D04** — BottomTab 切换 日志 / 问题 / 事件 → 3 个 Tab 内容独立、互不干扰
- [⏳] **Playwright: E2E-D05** — 删除问题 → 乐观删除 UI 立即移除 + 列表刷新
- [⏳] **Playwright: E2E-D06** — 清理已解决 → 列表仅剩活跃问题（resolved=false）
- [⏳] **Playwright: E2E-D07** — 点击导出 → 浏览器下载 ZIP，解压含 meta.json + incidents.json + system.log
- [⏳] **Playwright: E2E-D08** — 停止后端服务 → 所有 HealthCard 变红 + ErrorBoundary 不触发白屏
- [⏳] **Playwright: E2E-D09** — 恢复后端服务 → HealthCard 逐个恢复绿色 + toast 消失
- [⏳] **Playwright: E2E-D10** — 环形缓冲 20+1 → 第 21 条覆盖第 1 条，缓冲区保持 20 上限

---

## 验收标准

1. 6 张 HealthCard 四态（normal / warning / error / gray）正确渲染
2. 4 列 RealTimeMetrics 进度条 + 数值实时更新
3. RightPanel 6 属性 + ErrorLog + 3 操作按钮（复制诊断 / 重试 / 导出）全部功能正常
4. BottomTab 3 Tab（日志 / 问题 / 事件）内容独立切换
5. Sidebar 双 Tab（系统健康 / 数据源）独立筛选
6. DiagnosticTools 4 按钮（检测 / 导出 / 清理 / 重启）全部可用
7. `emit_diagnostic_issue()` 公共 API 正确触发并写入 SQLite
8. `useSourceHealth` 10 源扫描 + 动态频率 + 沉寂检测 + SSE 断开暂停
9. `diagnosticStore` 环形缓冲 20 + 去重 3s + Map 上限 50
10. ErrorBoundary 两层保护（路由级 + 全局）不白屏

---

## Closure Checklist

| # | 验证项 | 状态 |
|---|--------|:--:|
| 1 | 6 张 HealthCard 四态正确 | [x] |
| 2 | 4 列 RealTimeMetrics 正常 | [x] |
| 3 | RightPanel 6 属性 + 3 按钮 | [x] |
| 4 | BottomTab 3 Tab 独立切换 | [x] |
| 5 | Sidebar 双 Tab 筛选 | [x] |
| 6 | 4 工具按钮全部可用 | [x] |
| 7 | `emit_diagnostic_issue()` API | [x] |
| 8 | `useSourceHealth` 10 源扫描 | [x] |
| 9 | `diagnosticStore` 环形缓冲 + 去重 | [x] |
| 10 | ErrorBoundary 两层保护 | [x] |
| 11 | 133 测试全绿 | [x] |
| 12 | cargo clippy 0 warning | [x] |

## Invariants（不变量）

- **INV-01**: DesktopShell 必须在所有子组件渲染前从 layoutStore/moduleRegistryStore/appConfigStore 读取状态 — 组件测试验证 Props 注入顺序
- **INV-02**: 所有 UI 组件为纯展示组件，不直接读 Store，只通过 Props 接收数据 — grep `useLayoutStore|useModuleRegistryStore` 在 `components/00-foundation/` 下结果为 0
- **INV-03**: ActivityBar 图标数量 = moduleRegistry 已注册模块数 + 固定图标（设置） — 渲染测试计数断言
- **INV-04**: 同一时间只有一个模块图标处于激活态 — 集成测试验证 `activeModuleId` 唯一性
- **INV-05**: ConnectionStatus 每 10s 自动 poll `/api/v1/health` — 测试验证 `setInterval` 调用
- **INV-06**: 前端不混用 Tauri IPC — 所有后端通信走 HTTP `fetch()` — grep `invoke\(` 在 `src/` 下结果为 0（除 Tauri setup 外）
- **INV-07**: API 超时 30s 后 AbortController 自动取消 — 测试验证 `AbortSignal` 超时行为
- **INV-08**: QuickActionCard 必须始终为 2×2 Grid 布局（4 张卡片） — 渲染测试计数 = 4
- **INV-09**: RecentItemsList 最多显示 5 项 — 传入 10 项数据验证只渲染 5 项
- **INV-10**: StatusBar 始终可见，不受模块切换影响 — 切换模块后验证 StatusBar 仍存在

---

## E2E 测试清单

- [⏳] **Playwright: E2E-01 — 启动应用 → 检查布局完整性 | TitleBar/ActivityBar/Sidebar/ContentArea/StatusBar 全部渲染**
- [⏳] **Playwright: E2E-02 — 点击 ActivityBar 图标 → 模块切换 | ContentArea 切换 / Sidebar 更新 / URL 变化 / 激活态样式**
- [⏳] **Playwright: E2E-03 — 快捷键 ⌘1～⌘8 → 模块切换 | 同 E2E-02，通过键盘触发**
- [⏳] **Playwright: E2E-04 — 欢迎页 → 快速操作卡片 | 4 张卡片渲染 / hover 动效 / 点击导航**
- [⏳] **Playwright: E2E-05 — 欢迎页 → 最近打开列表 | 最多 5 项 / 空记录隐藏 / 加载骨架屏**
- [⏳] **Playwright: E2E-06 — 停止后端 → 连接状态变红 | 绿→红 + toast 通知**
- [⏳] **Playwright: E2E-07 — 恢复后端 → 连接状态恢复绿 | 红→绿 + 自动恢复**
- [⏳] **Playwright: E2E-08 — 断网 → 所有 API 调用失败 | EmptyState 显示 + 重新加载按钮可用**
- [⏳] **Playwright: E2E-09 — 点击重新加载 → 恢复 | EmptyState 消失 / 模块列表重新渲染**
- [⏳] **Playwright: E2E-10 — SSE 事件流 → 插件变更通知 | 插件 toggle 后前端实时更新（30s 内）**

---

## 验收标准

1. **Props Contract 校验**: 11 个组件全部通过
2. **5 态覆盖**: default / hover / active / empty / error
3. **连接状态三态**: ConnectionStatus 绿/黄/红 + toast 通知
4. **快捷键覆盖**: ⌘1–⌘8 全功能
5. **Store 改造完成**: layoutStore / moduleRegistryStore / recentItemsStore
6. **CSS 令牌扩展**: 新增 8 个 + accent 颜色修正
7. **Module Registry 常量**: 补充完整
8. **Tauri 可运行**: `cargo tauri dev` 正常启动
9. **组件测试**: 全部 10 个组件测试通过
10. **API 端点**: 后端 7 API 全部可响应
