# 06-bottom-panel — Tasks

> 入口: `docs/specs/changes/06-bottom-panel/define.md`
> 契约: `docs/specs/contracts/store-contracts.md` §1 (layoutStore), §6 (panelStore)
> 原型: `prototypes/design-prompt.md`, `prototypes/ui-ux-logic.md`

---

## T1 — BottomPanel 容器重构（固定 5-Tab）

- [ ] T1.1 将 `BottomPanel.tsx` 从 module-context 动态 Tab 改为固定 5-Tab: logs / terminal / output / problems / queue（design 决策 1）
- [ ] T1.2 添加 `DragHandle` 组件（h-[3px], hover bg-primary, cursor ns-resize），mousedown 拖拽调整高度 120-600px，释放时 snap 到 10px 整数（design 决策 2）
- [ ] T1.3 高度写入 `layoutStore.bottomPanelHeight` + localStorage persist（key: `amh-layout`）
- [ ] T1.4 添加 CollapseButton（chevron ▼/▶），`toggleBottomPanel()` → 200ms transition（prototype §7）
- [ ] T1.5 Tab 激活态: `border-b-2 border-primary`，inactive: `text-muted-foreground`
- [ ] T1.6 Tab 高度 < 150px 时精简为图标模式（隐藏文字）（prototype §6.3）
- [ ] T1.7 每个 Tab 添加 `TabBadge`（problem count / queue count），10px font, rounded-full
- [ ] T1.8 面板内容区仅渲染 activeTab（条件渲染，非 display:none）（design 决策 6）
- [ ] T1.9 键盘快捷键: `Ctrl+J` 切换折叠（prototype §5, contracts §4.3）
- [ ] T1.10 窗口 resize → 若 `panelHeight > viewport * 0.5` → 自动调整为 `viewport * 0.4`（prototype §6.4）

## T2 — 日志面板（logs Tab）

- [ ] T2.1 SSE 生命周期绑定 Tab 可见性: `activeTab === 'logs' && panelOpen` → `new EventSource`，离开/折叠 → `.close()`（design 决策 3, prototype §3.3）
- [ ] T2.2 SSE 重连状态机: backoff 1s→2s→4s，≥3 次停止自动重试（prototype §4.3）
- [ ] T2.3 `SseReconnectBanner` 4 变体: disconnected(黄) / reconnecting(蓝+spinner) / success(绿,2s auto-dismiss) / error(红+手动重试)（prototype §4.1, §4.4）
- [ ] T2.4 快速切 Tab debounce 200ms 防竞态（prototype §7.1）
- [ ] T2.5 `LogFilterBar`: LevelSelect 单选 chip 着色（ERROR=红/WARN=黄）、SourceMultiSelect Badge chip + ✕、SearchInput 200ms debounce + ✕ 清除（prototype §2.3）
- [ ] T2.6 `LogList` react-virtuoso: `followOutput={autoScroll ? 'smooth' : false}`，`atBottomStateChange` 控制 autoScroll
- [ ] T2.7 自动滚动关闭时浮动按钮 "↓ N 条新日志"，点击滚底+恢复自动滚动（prototype §5.3）
- [ ] T2.8 `LogRow`: 时间(w-16) + 级别(w-12 bold 着色) + 源(w-16 truncate) + 消息(flex-1 truncate)（prototype §5.3）
- [ ] T2.9 日志行单击选中（bg-accent/20 + border-l-2）、双击复制完整 JSON + Toast
- [ ] T2.10 `LogToolBar`: 清空(AlertDialog 确认 → DELETE /api/logs) / 复制选中 / 导出 JSON / 导出 Text + 计数显示
- [ ] T2.11 5 态全覆盖: Loading（骨架+连接中）/ Empty（"暂无日志记录"）/ Normal（虚拟滚动）/ Error（⚠️+重试+复制诊断）/ SSE Disconnected（4 变体横幅+历史日志保留）（prototype §5.1-5.5）

## T3 — 问题面板（problems Tab）

- [ ] T3.1 `ProblemsFilter`: LevelToggle(ERROR/WARN/INFO/DEBUG) + SourceFilter(诊断来源) + ResolvedFilter(全部/未解决/已解决)（prototype §2, spec §5.2）
- [ ] T3.2 `ProblemsTable`: 4 列(LevelEmoji | Description | Source | Time 倒序)，行 hover + 选中态
- [ ] T3.3 `ProblemDetail`: 展开完整描述 + 关联日志摘要 + 建议修复方案
- [ ] T3.4 `ProblemsToolbar`: 清除已解决 / 复制选中 / 导出 ZIP（复用诊断系统数据收集）
- [ ] T3.5 问题面板 4 态覆盖: loading(skeleton) / empty / data / error（prototype §5 通用 5 态）
- [ ] T3.6 问题被外部删除 → Toast "该问题已被移除"（prototype §7.4）

## T4 — 任务队列摘要（queue Tab）

- [ ] T4.1 `QueueSummary`: 活跃计数 + 按任务类型分布 chips
- [ ] T4.2 `MiniTaskList`: 最多 5 条活跃任务，`MiniTaskRow` 含 StatusDot(绿=运行中/黄=排队) + TaskType + TaskTitle（prototype §1 组件树）
- [ ] T4.3 `QueueEmptyState`: "暂无活动任务" 居中占位（prototype §1 组件树）

## T5 — 终端/输出占位

- [ ] T5.1 Terminal 占位: "终端功能即将上线" + Terminal icon + TabDataSource 接口预留
- [ ] T5.2 Output 占位: "输出面板即将上线" + FileOutput icon + TabDataSource 接口预留

## T6 — 响应式适配

- [ ] T6.1 Desktop (≥1280px): 5 Tab 图标+文字+badge，完整日志行 4 列，完整工具栏
- [ ] T6.2 Compact (1024–1279px): Tab 仅图标+badge，FilterBar 折叠为弹出菜单，日志行隐藏 Source
- [ ] T6.3 Narrow (800–1023px): 日志行仅时间+级别+消息，工具栏精简
- [ ] T6.4 Mobile (<800px): 面板变为全屏 Sheet (60vh)，日志行仅时间+消息

## T7 — 测试

- [ ] T7.1 BottomPanel 容器: Tab 切换、折叠/展开、高度拖拽 snap、Ctrl+J 快捷键
- [ ] T7.2 DragHandle: 拖拽范围 120-600px、snap 到 10px、窗口 resize 联动
- [ ] T7.3 SSE 重连状态机: 4 状态转换 + backoff 策略 + 3 次失败停止
- [ ] T7.4 LogFilterBar: 级别单选过滤、源多选过滤、关键字搜索 debounce
- [ ] T7.5 react-virtuoso: followOutput 开/关、浮动 "新日志" 按钮
- [ ] T7.6 问题面板: 三维过滤、批量清除、ZIP 导出、外部删除 Toast
- [ ] T7.7 响应式: 4 断点下组件渲染正确、Tab 列精简
- [ ] T7.8 懒加载: 非活跃 Tab 不渲染 DOM、切换恢复滚动位置
- [ ] T7.9 SSE 竞态: 快速切 Tab 不重复建连、旧连接 cleanup
