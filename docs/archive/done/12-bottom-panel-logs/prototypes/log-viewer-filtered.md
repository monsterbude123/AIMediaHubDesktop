# Prototype: LogViewer — 过滤激活态

> **对应 Spec**: 12-bottom-panel-logs §S4 (多维过滤) + §E3 (交互全流程)  
> **技术栈**: React 19 + Zustand 5 + shadcn/ui  
> **状态机**: logFilterStore (Zustand) — level / source[] / text 三个字段

---

## 1. 线框图（过滤激活态 — 级别=ERROR + 源=Scanner + 关键字="fail"）

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ BottomPanel ── [日志●]  [终端]  [输出]  [问题]  [队列]                       [∧ 折叠]    │
│ ════════════════════════════════ 拖拽分隔线（高度 120~600px）══════════════════════════════════  │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐    │
│ │ [级别: ERROR ▼]  [源: Scanner ✕  Diagnostic ✕ ▼]  [🔍 fail ✕]    [🔄 自动滚动 ✓]    │    │  ← 过滤栏激活
│ ├──────────────────────────────────────────────────────────────────────────────────────┤    │
│ │ │ 12:36:00  ERROR   Scanner    无法解析文件: IMG_9999.HEIC (codec 不支持) — retry failed│  │    │
│ │ │ 12:36:01  ERROR   Scanner    扫描失败: /mnt/old-photos (permission denied)          │  │    │
│ │ │ 12:36:02  ERROR   Diagnostic /api/v1/assets 返回 503 — connection failed            │  │    │  ← 过滤后列表
│ │ │ 12:36:03  ERROR   Scanner    缩略图生成失败: gen_05.png (disk full)                  │  │    │  flex-1
│ │ │ 12:36:04  ERROR   Diagnostic 诊断包导出失败: feedback.zip write failed              │  │    │  overflow-auto
│ │ │ 12:36:05  ERROR   Scanner    扫描任务被取消: cancelled by user                      │  │    │
│ │ │ 12:36:06  ERROR   Diagnostic /api/v1/aigc/tasks 提交失败 — 500 internal error     │  │    │
│ │ │ 12:36:07  ERROR   Scanner    元数据提取失败: exif read failed (corrupted)            │  │    │
│ │ │ 12:36:08  ERROR   Scanner    缩略图任务队列满: backlog 524/500 — fail-fast 触发     │  │    │
│ │ │ 12:36:09  ERROR   Diagnostic 报告重试 3/3 失败: request_id=uuid-9999              │  │    │
│ │ ▼                                                                                    │  │    │
│ ├──────────────────────────────────────────────────────────────────────────────────────┤    │
│ │ [🗑 清空日志]  [📋 复制选中]  [⬇ 导出 JSON ▼]  [⬇ 导出 Text]   │ 10,000 条 | 过滤后 9│    │  ← 计数变化
│ └──────────────────────────────────────────────────────────────────────────────────────┘    │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ StatusBar  🟢 已连接  │  📦 资产 1,247  │  📋 任务 2  │  🔴 9 个问题  │  [∨ 折叠面板]              │  ← StatusBar 联动
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 过滤态视觉特征

- 过滤栏激活元素：圆角 + accent 色边框
- 级别下拉 chip：ERROR 背景色 = `bg-red-500/10 text-red-400 border-red-500/30`
- 源多选 chip：每选一个源显示一个可关闭的 chip (shadcn Badge)
- 关键字输入：右侧「✕」按钮清空文本
- 列表区：所有行均满足 AND 逻辑（level=ERROR AND source ∈ {Scanner,Diagnostic} AND message 包含 "fail"，case-insensitive）

---

## 2. 交互说明

| 元素 | 行为 | 触发条件 | 反馈 | 关联 spec |
|------|------|----------|------|-----------|
| 级别 chip `[级别: ERROR ▼]` | 显示当前选中级别 | — | 文字 = "ERROR"，底色 = red-500/10 | S4 |
| 源 chip `[源: Scanner ✕ Diagnostic ✕]` | 展示已选源 + 单个移除 | 点击 ✕ → 从过滤集合移除 | chip 立即消失，列表重新过滤 | S4 |
| 源 chip 末尾 `[▼]` | 打开多选弹层 | 点击 | shadcn Popover，含 9 个源的 Checkbox | S4, E3 |
| 关键字输入 `[🔍 fail ✕]` | 自由文本子串匹配 | 输入 → 200ms debounce → logFilterStore.text='fail' | 列表过滤，text='' 时清除 | S4, E3 |
| 关键字清除 `[✕]` | 清空关键字 | 点击 | 文本清空，列表恢复（保留其他过滤） | S4 |
| 列表行（无数据时） | — | 过滤后 0 条 | 显示「(无匹配日志)」占位（不显示空数据提示） | S4 |
| 工具栏计数 `10,000 条 \| 过滤后 9` | 显示过滤后条数 | logFilterStore 任意字段变化 | 数字实时更新 | S4 |
| StatusBar 问题计数 | 联动显示 | ERROR 过滤后过滤后条数 | `🔴 9 个问题`（与过滤数同步） | S4 |
| 重置过滤 | 清除所有过滤 | — | **不提供 UI 按钮**（Out of Scope，避免增加复杂度） | S4, Out of Scope |

---

## 3. 样式说明

### 3.1 过滤栏激活态

```css
.filter-active {
  background: hsl(var(--accent) / 0.1);
  border: 1px solid hsl(var(--accent) / 0.3);
}

.level-chip-error {
  background: rgb(239 68 68 / 0.1);   /* bg-red-500/10 */
  color: rgb(248 113 113);             /* text-red-400 */
  border: 1px solid rgb(239 68 68 / 0.3);
}
```

### 3.2 列表过滤性能

- 过滤在**前端**进行（zundo + useMemo），不调后端 API
- 10,000 条过滤耗时 < 16ms（in-memory filter）
- 过滤过程不重新订阅 SSE，新日志到达后立即应用当前过滤器

### 3.3 z-index

| 元素 | z-index |
|------|---------|
| 源多选 Popover 弹层 | 30（高于过滤栏） |
| 关键字清空按钮 tooltip | 25 |
| 列表行 hover 高亮 | 1（同级） |

---

## 4. 状态变化

| 状态名 | 触发条件 | 线框图差异 | 数据需求 |
|--------|---------|-----------|---------|
| **过滤激活（无结果）** | 过滤后 0 条 | 列表区显示「(无匹配日志)」 | filtered.length = 0 |
| **过滤激活（有结果）** | 过滤后 ≥ 1 条 | 显示过滤后列表 | filtered.length ≥ 1 |
| **过滤激活 + 选中** | 过滤态下点击日志行 | 选中行高亮 + 工具栏复制按钮可用 | filtered.length ≥ 1 + selected = 1 |
| **过滤激活 + 自动滚动关闭** | 用户向上滚动到顶部 | 暂停横幅出现 `[⏸ 暂停]`，新日志不滚动 | autoscroll=false |
| **过滤激活 + SSE 断线** | EventSource.onerror | 顶部红色横幅 + 列表继续显示（不重连过滤） | — |

---

## 5. 移交清单（待 ui-ux-pro-max 决策）

| # | 待定项 | 建议默认 | 移交方 |
|---|--------|---------|--------|
| 1 | 级别 chip 的圆角 | rounded-md | ui-ux-pro-max |
| 2 | 源 chip 的最大显示数量（超出折叠） | 3 个 + `+N` 折叠 | ui-ux-pro-max |
| 3 | 关键字输入的 placeholder | 「搜索消息文本…」 | ui-ux-pro-max |
| 4 | 「无匹配日志」占位的视觉 | 居中 + 灰字 + text-sm | ui-ux-pro-max |
| 5 | 源多选 Popover 内的 9 个源排序 | 按字母升序 | ui-ux-pro-max |
| 6 | 过滤栏激活态的过渡动画 | transition-colors 100ms | ui-ux-pro-max |

---

## 6. 与上游对比

| 特性 | 10-app-shell 原型 | 12-bottom-panel-logs 增量 |
|------|------------------|--------------------------|
| 过滤栏 | ❌ 未设计 | ✅ 4 元素：级别 / 源 / 关键字 / 自动滚动 |
| 多维过滤 | ❌ | ✅ AND 逻辑 |
| 状态联动 StatusBar | ❌ | ✅ ERROR 过滤后 StatusBar 问题计数 = filtered.length |
| 工具栏 | 仅 3 个基础按钮（图 2） | 增「导出 JSON」「导出 Text」+ 计数显示 |
| 自动滚动开关 | 仅底部「🔽 自动滚动: 开」| 顶部 toggle 组件 + 暂停横幅（增强） |
