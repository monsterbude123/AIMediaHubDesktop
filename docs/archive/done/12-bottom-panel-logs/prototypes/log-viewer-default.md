# Prototype: LogViewer — 默认状态（实时日志流）

> **对应 Spec**: 12-bottom-panel-logs §S1/S2/S3 + §Acceptance Criteria  
> **技术栈**: React 19 + Tailwind CSS 4 + Zustand 5 + react-virtuoso  
> **上游引用**: [10-app-shell/prototypes/bottom-panel.md §图2](../../10-app-shell/prototypes/bottom-panel.md) — 容器级线框（已交付）  
> **增量贡献**: 过滤栏、级别颜色、选中复制、SSE 自动滚动

---

## 1. 线框图（默认状态 — 实时日志流）

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ BottomPanel ── [日志●]  [终端]  [输出]  [问题]  [队列]                       [∧ 折叠]    │  ← Tab 高亮日志
│ ════════════════════════════════ 拖拽分隔线（高度 120~600px）══════════════════════════════════  │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐    │
│ │ [级别: 全部 ▼]  [源: 全部 ▼]  [🔍 搜索消息文本]            [🔄 自动滚动 ✓]  [⏸ 暂停]    │    │  ← 过滤栏 h-9
│ ├──────────────────────────────────────────────────────────────────────────────────────┤    │
│ │ │ 12:34:56  INFO    Axum      服务启动于 127.0.0.1:24680                          │     │    │
│ │ │ 12:34:57  DEBUG   Scanner   开始扫描 /mnt/local/Wallpapers                       │     │    │
│ │ │ 12:34:58  INFO    DB        数据库迁移完成: 13 migrations applied               │     │    │
│ │ │ 12:35:00  INFO    Asset     挂载已就绪: /mnt/local/Wallpapers (类型: 本地存储)  │     │    │
│ │ │ 12:35:01  INFO    Workbench Workbench 启动完成, 活动模块: assets                │     │    │
│ │ │ 12:35:32  INFO    Scanner   扫描完成: /mnt/local/Wallpapers → 1,247 个文件        │     │    │  ← 虚拟滚动区
│ │ │ 12:35:33  WARN    Plugin    插件 comfyui-integration 响应超时 (2.3s > 2.0s)     │     │    │  flex-1
│ │ │ 12:35:35  INFO    Asset     任务 task-008 已入队 (图生图, DeepSeek-V3)            │     │    │  overflow-auto
│ │ │ 12:35:45  INFO    AIGC      任务 task-008 已完成: 图生图 gen_04.png → gen_08.png  │     │    │
│ │ │ 12:36:00  ERROR   Scanner   无法解析文件: IMG_9999.HEIC (codec 不支持)           │     │    │
│ │ │ 12:36:01  INFO    Diagnostic 报告提交成功: request_id=uuid-1234                   │     │    │
│ │ │ 12:36:02  DEBUG   HTTP      GET /api/v1/assets → 200 (45ms)                       │     │    │
│ │ │ 12:36:05  INFO    Asset     缩略图生成完毕: 1,247/1,247 (100%)                    │     │    │
│ │ │ 12:36:10  WARN    Plugin    插件 stable-diffusion-webui 重连中 (attempt 2/3)    │ ★   │ ← 当前选中
│ │ │ 12:36:15  INFO    SSE       /api/logs/stream 已连接 (订阅 ID: sub-001)            │     │    │
│ │ │ 12:36:20  INFO    Asset     新增资产: gen_08.png (1024×1024)                       │     │    │
│ │ │ 12:36:25  INFO    Diagnostic 诊断事件已记录: api 请求 503                          │     │    │
│ │ │ 12:36:30  DEBUG   Plugin    plugin.manifest: 解析成功 (15 manifest fields)         │     │    │
│ │ │ 12:36:35  ERROR   HTTP      POST /api/v1/aigc/tasks → 500 (Internal Server Error)│     │    │
│ │ │ 12:36:36  INFO    Diagnostic 报告提交成功: request_id=uuid-5678                    │     │    │
│ │ │ 12:36:40  INFO    AIGC      任务 task-009 已入队 (视频生成, Wan2.1)               │     │    │
│ │ ▼ (滚动到底部，自动跟踪新日志)                                                          │     │    │
│ ├──────────────────────────────────────────────────────────────────────────────────────┤    │
│ │ [🗑 清空日志]  [📋 复制选中 (1)]  [⬇ 导出 JSON ▼]  [⬇ 导出 Text]   │ 10,000 条 | 已加载│    │  ← 工具栏 h-9
│ └──────────────────────────────────────────────────────────────────────────────────────┘    │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ StatusBar  🟢 已连接  │  📦 资产 1,247  │  📋 任务 2  │  🔴 1 个问题  │  [∨ 折叠面板]              │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 级别颜色映射

```
INFO    → text-green-400
DEBUG   → text-muted-foreground
WARN    → text-yellow-400
ERROR   → text-red-400
```

### 1.2 选中行高亮

```
background: hsl(var(--accent) / 0.2)  ← bg-accent/20
border-left: 2px solid hsl(var(--accent))
```

---

## 2. 交互说明

| 元素 | 行为 | 触发条件 | 反馈 | 关联 spec |
|------|------|----------|------|-----------|
| 级别下拉 `[级别: 全部 ▼]` | 切换过滤级别 | 点击下拉 → 选项 (全部/INFO/DEBUG/WARN/ERROR) | 列表立即重新过滤（前端），高亮选中 | S4, E3 |
| 源多选 `[源: 全部 ▼]` | 切换过滤源 | 点击 → 多选弹层 (Axum/Scanner/DB/Asset/Plugin/AIGC/HTTP/Diagnostic/SSE) | 列表立即重新过滤 | S4, E3 |
| 关键字输入 `[🔍 搜索消息文本]` | 自由文本子串匹配 message | 输入 → 200ms 防抖 → 列表过滤 | 输入框右侧出现「✕」清除按钮 | S4, E3 |
| 自动滚动 `[🔄 自动滚动 ✓]` | 切换自动滚动开/关 | 点击 | 图标切换：🔄=开 ⏸=关；关闭时新日志在顶部插入（不滚动跟随） | S3 |
| 暂停 `[⏸ 暂停]`（新日志到达且未滚动到底） | 临时暂停自动滚动 | 自动滚动开 + 用户向上滚动时出现 | 点击 → 横幅变「▶ 恢复自动滚动」 | S3 |
| 日志行（普通） | 单击选中 | 单击 | 高亮 + 工具栏「复制选中」启用 | S5 |
| 日志行（双击） | 复制到剪贴板 | 双击 | Toast: 已复制 | E3 |
| 清空日志 `[🗑 清空日志]` | 清空后端 ring buffer | 点击 → 确认弹窗 → DELETE /api/logs | 列表清空，工具栏计数 = 0 | S5, E3 |
| 复制选中 `[📋 复制选中 (1)]` | 复制选中行到剪贴板 | 有选中行时启用 | 复制文本 = 选中行的完整 JSON | S5, E3 |
| 导出 JSON `[⬇ 导出 JSON ▼]` | 触发文件下载 | 点击 → 调 GET /api/logs/export?format=json | 浏览器下载 `logs-{timestamp}.json` | E4 |
| 导出 Text `[⬇ 导出 Text]` | 触发文件下载 | 点击 → 调 GET /api/logs/export?format=text | 浏览器下载 `logs-{timestamp}.log` | E4 |
| 工具栏计数 | 实时显示 ring buffer 当前大小 | SSE 推送 / 过滤变化 | `10,000 条 \| 已加载 8,432 条` | I1, S2 |

---

## 3. 样式说明

### 3.1 布局

```
LogsView (flex-col, h-full, bg-background)
├── FilterBar (flex, h-9, items-center, gap-2, px-3, border-b)
│   ├── LevelSelect (w-28)        # shadcn <Select>
│   ├── SourceMultiSelect (w-40)  # shadcn <Popover> + <Command>
│   ├── SearchInput (flex-1, max-w-md)  # shadcn <Input> + debounce
│   └── AutoScrollToggle (ml-auto)  # 自定义 Toggle 组件
├── LogList (flex-1, overflow-hidden)  # react-virtuoso Virtuoso
│   └── LogRow (flex, h-6, items-center, gap-2, px-3, font-mono, text-xs)
│       ├── Time (text-muted-foreground, w-16)
│       ├── Level (w-12, font-bold)  # 颜色见 §1.1
│       ├── Source (w-16, text-muted-foreground)
│       └── Message (flex-1, truncate)
└── ToolBar (flex, h-9, items-center, justify-between, gap-2, px-3, border-t)
    ├── Actions (flex, gap-2) [清空] [复制] [导出 JSON ▼] [导出 Text]
    └── Count (text-xs, text-muted-foreground)  # 10,000 条 | 已加载 8,432
```

### 3.2 响应式断点

| 断点 | 行为 |
|------|------|
| ≥ 1024px | 过滤栏 4 元素横排，工具栏完整显示 |
| 768~1023px | 源多选折叠为图标按钮，工具栏按钮图标 + tooltip |
| < 768px | 移动端 BottomPanel 全屏栈模式（10 已有，移动端 BottomPanel 不渲染 LogsView） |

### 3.3 z-index

| 条件 | z-index |
|------|---------|
| 日志行选中 tooltip | 30 |
| SSE 重连横幅 | 25（在 LogList 之上） |
| 过滤栏下拉弹层 | 20 |
| 工具栏确认对话框 | 40 |

---

## 4. 状态变化

| 状态名 | 触发条件 | 线框图差异 | 数据需求 | 关联 spec |
|--------|---------|-----------|---------|-----------|
| **默认（已加载）** | SSE 已连接 + 有日志 | 完整三段：过滤栏 + 列表 + 工具栏 | ring buffer ≥ 1 条 | S1, S2, E1 |
| **空数据** | SSE 已连接 + ring buffer 为 0 | 列表区替换为「暂无日志记录」占位 | ring buffer = 0 | S1, E1 |
| **加载中** | 首次连接 SSE（200ms 内） | 列表区显示「⏳ 连接中…」骨架 | — | S1 |
| **SSE 断线** | EventSource.onerror | 顶部出现红色横幅「⚠️ 连接断开，正在重连…」 | — | S6 |
| **错误** | 后端返回 5xx | 列表区显示「⚠️ 无法加载日志」+ [重试] 按钮 | — | S1 |

---

## 5. 移交清单（待 ui-ux-pro-max 决策）

| # | 待定项 | 建议默认 | 移交方 |
|---|--------|---------|--------|
| 1 | 选中行的边框颜色 | accent 色 | ui-ux-pro-max |
| 2 | 自动滚动图标的 hover 态 | 浅色背景 + tooltip | ui-ux-pro-max |
| 3 | 关键字输入的「✕」清除按钮位置 | 输入框右侧内嵌 | ui-ux-pro-max |
| 4 | 工具栏计数字体大小 | text-xs（默认） | ui-ux-pro-max |
| 5 | 列表行间距 | py-0（紧凑） | ui-ux-pro-max |
| 6 | 级别下拉的圆角 | rounded-md（shadcn 默认） | ui-ux-pro-max |
| 7 | 源多选的弹层宽度 | w-64 | ui-ux-pro-max |
| 8 | 「自动滚动 ✓」的勾选图标 | shadcn Check 图标 | ui-ux-pro-max |

---

## 6. 与上游原型对齐声明

- 5 Tab 顺序 / 折叠按钮位置 / 高度范围 / StatusBar 联动 → **完全沿用** `10-app-shell/prototypes/bottom-panel.md` 图 2，本文件不重复
- 拖拽分隔线视觉 / z-index / 折叠动画 → **沿用** 10-app-shell §5.2/5.3
- 空数据占位文案「暂无日志记录，应用启动后将自动记录操作日志」→ **沿用** 10-app-shell 图 8
