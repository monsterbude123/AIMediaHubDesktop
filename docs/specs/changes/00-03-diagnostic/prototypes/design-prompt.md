---
layer: fact
---

# 诊断系统 — 设计提示词

> **视觉源**: [`aigc-desktop-ui.design/pages/diagnostic.html`](../../../../../aigc-desktop-ui.design/pages/diagnostic.html)（标题: 诊断 — AIGC Media Hub）+ `error-fallback.html` + `toast-feedback.html`（同目录）
> 来源：`aigc-desktop-ui.design/pages/diagnostic.html` 视觉规范 + `aigc-desktop-ui.design/pages/error-fallback.html` + `aigc-desktop-ui.design/pages/toast-feedback.html` 交互规范。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `diagnostic.html` | 诊断 — AIGC Media Hub | 系统健康监视 — 6 核心服务运行状态 + 资源指标 + 问题列表 + 实时日志流 |
| 辅助 | `error-fallback.html` | 错误回退 — AIGC Media Hub | 组件级 ErrorBoundary 回退态 — 错误图标 + 错误摘要 + 重试按钮 |
| 辅助 | `toast-feedback.html` | Toast 通知 — AIGC Media Hub | 全局 Toast — success/warning/error/info 4 态，自动消失队列管理 |

---

## 1. 页面描述

诊断系统是 AIGC Media Hub 桌面端的系统健康监视与故障排查枢纽，面向开发者和运维用户。核心场景：

| 场景 | 用户意图 |
|------|---------|
| 系统概览 | 一眼看清 6 个核心服务的运行状态和实时资源指标 |
| 问题诊断 | 点击异常卡片 / 侧边栏条目查看详细错误日志和属性 |
| 日志追踪 | 底部面板实时滚动查看系统日志流，按 source 过滤 |
| 崩溃恢复 | 页面异常时复制诊断信息或重试 / 重新加载 |
| 配置调优 | 设置页调整健康监控阈值 / 扫描周期 / 防抖参数 |

---

## 2. 布局骨架

```
┌──────────────────────────────────────────────────────────┐
│ TitleBar (h-11): [Activity icon+名称] [诊断中心] [─][□][×]│  ← bg-card
├──────┬──────────┬──────────────────────┬─────────────────┤
│ Act  │ Sidebar  │ Center Area          │ RightPanel      │
│ ivity│ (w-64)   │                      │ (w-96)          │
│ Bar  │          │                      │                 │
│ (w-12)│ TabBar   │ TabBar (诊断/日志)    │ 问题详情         │
│      │ ┌──────┐ │ ┌──────────────────┐ │ ┌─────────────┐ │
│  6   │ │系统  │ │ │ HealthGrid 3×2   │ │ │ 严重程度    │ │
│ icons│ │健康  │ │ │ (6 cards)        │ │ │ 首次出现    │ │
│      │ │──────│ │ │                  │ │ │ 最后出现    │ │
│heart │ │后端🟢│ │ │ ┌────┐┌────┐┌───┐│ │ │ 发生次数    │ │
│pulse │ │数据库🟢│ │ │ │后端││数据││GPU││ │ │ 端点        │ │
│green │ │GPU 🟡│ │ │ │正常││正常││警告││ │ │ 超时设置    │ │
│active│ │Comfy🟢│ │ │ └────┘└────┘└───┘│ │ │──────       │ │
│      │ │SD 🔴│ │ │ ┌────┐┌────┐┌───┐│ │ │ 错误日志    │ │
│      │ │磁盘🟢│ │ │ │Comf││SD  ││磁盘││ │ │ (mono 3行)  │ │
│      │ │      │ │ │ │正常││异常││正常││ │ │──────       │ │
│      │ │      │ │ │ └────┘└────┘└───┘│ │ │[重试连接]   │ │
│  set │ │      │ │ │                  │ │ │[编辑配置]   │ │
│ tings│ └──────┘ │ │ RealTime 4 cards │ │ │[忽略]       │ │
│      │          │ │ CPU/内存/GPU/网络 │ │ └─────────────┘ │
│      │          │ │                  │ │                 │
│      │          │ │ DiagnosticTools  │ │                 │
│      │          │ │4按钮 3默认+1危险  │ │                 │
├──────┴──────────┴──────────────────────┴─────────────────┤
│ BottomPanel (h-40): [实时日志|问题(3)|事件]               │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ [16:45:35] INFO  健康检查完成 — 5/6 服务正常          │ │
│ │ [16:45:30] WARN  GPU 使用率超过 75% — 当前 78%       │ │
│ │ [16:45:25] ERROR SD API 连接失败 — ConnectionTimeout  │ │
│ │ ... (auto-scroll, JetBrains Mono 11px)               │ │
│ └──────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────┤
│ StatusBar (h-6): 🟢已连接 · 5/6服务正常·1异常 · GPU:78% │
│                   · VRAM:12.3GB · v0.9.0                 │
└──────────────────────────────────────────────────────────┘
```

**浮动 / 覆盖层（未在骨骼图中显示）**：
- `ErrorBoundary fallback` — 路由级（Center 区内居中） / 全局兜底（全屏 min-h-screen）
- `Toaster` — 右下角 sonner，position="bottom-right"，duration=4500ms
- 复制诊断降级区 — clipboard API 不可用时展开 `<pre>` 文本区

---

## 3. 核心组件清单

### 3.1 结构面板

| 组件 | 尺寸 | 背景 | 说明 |
|------|------|------|------|
| `TitleBar` | h-11 | bg-card | logo(Activity icon·绿色) + "AIGC Media Hub" + 中间"诊断中心" + 右侧窗口控制(─ □ ×) |
| `ActivityBar` | w-12 | bg-card | 6 图标纵列：heart-pulse(当前高亮·primary 色+底部指示条) + folder + play + image + box + 弹性空白 + settings |
| `Sidebar` | w-64 | bg-sidebar | "诊断"标题(h2·font-semibold) + 双 Tab(系统健康/数据源) + 6 项健康列表 |
| `Center` | flex-1 | bg-background | TabBar(h-9) + 诊断内容区(overflow-y-auto p-4) |
| `RightPanel` | w-96 | bg-card | 问题详情：属性表(6行) + 错误日志(mono) + 操作按钮(3) |
| `BottomPanel` | h-40 | bg-card | 3 Tab(实时日志/问题(N)/事件) + 日志流(auto-scroll, mono) |
| `StatusBar` | h-6 | bg-muted | 连接状态(绿点+"已连接") + 服务计数 + GPU/VRAM + 版本号 |

### 3.2 健康卡片（HealthGrid 3×2）

| 变体 | 状态圆点 | 状态文字色 | 边框 | 说明 |
|------|---------|-----------|------|------|
| 正常(Normal) | success `#22C55E` w-2.5 | text-success | border | green dot + "正常" + 指标描述 |
| 警告(Warning) | warning `#F59E0B` w-2.5 | text-warning | border | amber dot + "警告" + 阈值超出说明 |
| 异常(Error) | error `#EF4444` w-2.5 | text-error | `rgba(239,68,68,0.3)` | red dot + "异常" + 错误描述 + 红色边框 |

卡片结构：
```
┌─ border rounded-lg p-4 bg-card ─────────────┐
│ [标签 muted-foreground text-xs]    [● dot]   │
│ [状态文字 font-semibold text-sm]              │
│ [描述行 text-[11px] muted-foreground]         │
│ [补充行 text-[11px] muted-foreground]         │
└──────────────────────────────────────────────┘
```

### 3.3 实时指标卡片（RealTimeMetrics 4×1 grid）

```
┌── border rounded-lg p-3 bg-card ──┐
│ [标签 text-[11px] muted] [数值 mono] │
│ ████████░░░░  (h-1.5 迷你进度条)     │
└────────────────────────────────────┘

进度条颜色: CPU=primary / 内存=info / GPU=warning / 网络=primary
```

### 3.4 诊断工具按钮

| 变体 | 边框 | 背景 | 文字色 | 用途 |
|------|------|------|--------|------|
| 默认(Default) | border | bg-card | foreground | 运行连接检测 / 导出诊断报告 / 清理缓存 |
| 危险(Danger) | `rgba(245,158,11,0.3)` | bg-card | warning | 重启后端 |

```
规格: inline-flex items-center gap-1.5 rounded px-3 h-7 text-xs whitespace-nowrap
图标: Activity(运行) / Download(导出) / Trash2(清理) / RotateCw(重启)
```

### 3.5 ErrorBoundary Fallback

| 层级 | 定位 | 图标 | 标题 | 按钮 |
|------|------|------|------|------|
| 路由级 | Center 区内 flex-center | TriangleAlert amber-500 w-12 h-12 | "页面遇到问题" | [复制诊断] [重试] |
| 全局兜底 | 全屏 min-h-screen flex-center | TriangleAlert amber-500 w-16 h-16 | "应用遇到意外错误" | [复制诊断] [重新加载] |

复制诊断交互流水：
```
点击"复制诊断" → buildFeedbackBundle() → serializeBundleToText()
  → clipboard.writeText()
    ├── 成功 → 按钮变"已复制"(1.5s 恢复)
    └── 失败 → 展开 <pre> 文本区(bg-muted, mono, max-h-200)
```

### 3.6 Toast 通知（sonner）

| 类型 | 左边框 | 触发条件 |
|------|--------|---------|
| error | red `#EF4444` | status=0 / ≥500 |
| warning | amber `#F59E0B` | 4xx / 超时 |

```
┌──────────────────────────────────┐
│ 🔴 POST /api/... — 500           │  ← 标题
│ Internal Server Error            │  ← 描述
│              [复制诊断]           │  ← action
└──────────────────────────────────┘

规格: position="bottom-right", duration=4500ms, min-w-[356px] max-w-[420px]
背景: bg-card border border-border
去重: key="method:url:status", recentShown Map, 3000ms 窗口
silent 模式: 事故写入环形缓冲区但不弹 toast
Map GC: 5000ms 清理 / 50 条上限
```

### 3.7 侧边栏健康列表项

| 状态 | 行背景 | 状态文字色 |
|------|--------|-----------|
| 正常 | 无特殊背景 | muted-foreground |
| 异常 | `rgba(239,68,68,0.06)` | error `#EF4444` |

```
结构: py-2 px-3 rounded-md
  ├── 行1: [● dot w-2 h-2] [名称 text-xs font-medium]
  └── 行2: [描述 text-[11px] ml-4]
```

---

## 4. 视觉风格

### 4.1 设计令牌（CSS 变量）

```
Brand Primary:      #22C55E (--aigc-primary)
Background:         #0B0E14 (--aigc-background)
Foreground:         #E2E8F0 (--aigc-foreground)
Card:               #11151C (--aigc-card)
Elevated:           #191E28 (--aigc-elevated)
Muted:              #161B24 (--aigc-muted)
Muted Foreground:   #7C8495 (--aigc-muted-foreground)
Border:             #1E2430 (--aigc-border)
Input:              #161B24 (--aigc-input)
Sidebar:            #0F1218 (--aigc-sidebar)
Sidebar Foreground: #7C8495 (--aigc-sidebar-foreground)
Sidebar Accent:     #1A2030 (--aigc-sidebar-accent)
```

### 4.2 语义色板

| 令牌 | 颜色 | 用途 |
|------|------|------|
| Success | `#22C55E` | 绿点 / 进度条 / "正常"文本 / 已连接状态 |
| Warning | `#F59E0B` | 琥珀点 / "警告"文本 / GPU进度条>75% / 危险按钮边框 |
| Error | `#EF4444` | 红点 / "异常"文本 / error卡片边框 / toast error左边框 |
| Info | `#3B82F6` | 蓝进度条 / INFO 日志前缀 |

### 4.3 状态圆点

| 尺寸 | 颜色 | 场景 |
|------|------|------|
| w-2.5 h-2.5 rounded-full | success/warning/error | 健康卡片右上角 / 实时指标卡片 |
| w-2 h-2 rounded-full | success/warning/error | 侧边栏健康列表项 |
| w-1.5 h-1.5 rounded-full | success | StatusBar 连接状态 |

### 4.4 文字层级

| 层级 | 大小 | 粗细 | 颜色 | 用途 |
|------|------|------|------|------|
| 页面标题 | 14px | 600 | foreground | Sidebar "诊断" / 卡片标题 |
| 段落标题 | 13px | 500 | foreground | "实时指标" / "诊断工具" |
| 正文 | 12px | 400 | foreground | 卡片正文 / 列表项 / Tab 标签 |
| 辅助 | 11px | 400 | muted-foreground | 卡片描述 / 属性表标签 |
| 微字 | 10px | 400 | muted-foreground | StatusBar |
| 代码 | 11px | 400 | (按级着色) | 日志 / 端点 / 时间戳 |

### 4.5 字体

| 用途 | 字体栈 |
|------|--------|
| 正文 | `Inter`, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif |
| 代码 | `JetBrains Mono`, 'Fira Code', 'Cascadia Code', monospace |

### 4.6 圆角

| 尺寸 | 值 | 场景 |
|------|-----|------|
| sm | 4px | 小徽章 / 状态圆点 |
| md | 6px | 按钮 / Tab / input |
| lg | 8px | 卡片 / 面板 |
| xl | 12px | 大浮层 |

---

## 5. 五状态覆盖

### 5.1 加载态（Loading）

```
HealthGrid:      6 张卡片显示 skeleton（bg-muted + pulse 1.5s infinite），圆点灰色闪烁
RealTimeMetrics: 4 张卡片进度条 width=0%，数值 "-"（mono）
RightPanel:      属性区 6 行 skeleton 条（width 随机 60%-90%），ErrorLog 3 行 skeleton
BottomPanel:     3 行日志 skeleton（交替 width 40%-80%）
StatusBar:       "检测中..."（muted-foreground）
DiagnosticTools: 按钮正常渲染但 disabled（opacity-50 cursor-not-allowed）
Sidebar:         圆点全部 gray，描述文本 skeleton

骨架 pulse: opacity 50% ↔ 100%，duration 1.5s，CSS animation
```

### 5.2 空数据态（Empty）

```
HealthGrid:      6 张卡片正常显示（服务状态独立于 issues），全部 green dot + "正常"
RightPanel:      居中空状态：
  - 图标: lucide file-text (muted-foreground, w-12 h-12)
  - 文案: "暂无诊断问题" (text-sm muted-foreground)
  - 无操作按钮
BottomPanel:     "实时日志" tab 正常滚动，"问题" tab 居中 "无记录" (muted-foreground)
StatusBar:       "🟢 已连接 · 6/6 服务正常 · 最后检测: N 秒前"
```

### 5.3 正常态（Normal — 核心态）

```
HealthGrid 3×2 卡片:
  6 张诊断卡片，每张包含: 标签 + 状态圆点 + 状态文字 + 2行描述
  正常=green / 警告=amber / 异常=red(border rgba(239,68,68,0.3))

RealTimeMetrics 4×1:
  CPU 3%  绿色进度条 · 内存 234MB 蓝色进度条
  GPU 78% 琥珀进度条 · 网络 1.2MB/s 绿色进度条

RightPanel:
  选中异常服务 → 属性表(6行) + ErrorLog(3行 mono 级着色) + 操作按钮(3)
  选中正常服务 → 仅属性表(无日志无操作按钮)

BottomPanel 3 Tab:
  实时日志 — auto-scroll, mono 11px, 颜色: INFO=blue / WARN=amber / ERROR=red
  问题(N)    — 列表视图, 按时间倒序
  事件       — 时间线视图

StatusBar:
  "🟢已连接 · 5/6 服务正常 · 1 异常 · GPU:78% · VRAM:12.3GB · v0.9.0"

数据刷新: 每 5s 自动轮询 connectivity
```

### 5.4 错误态（Error）

```
API 不可达（status=0, SSE 断开）:

  HealthGrid:      所有卡片圆点 gray + 状态文本 "未知" + 边框 muted
  Sidebar:         所有 HealthItem 圆点 gray
  RealTimeMetrics: 数值 "--" + 进度条 0%
  Toast:           error "无法连接后端服务"（去重 3000ms，仅弹 1 次）
  StatusBar:       "⚠ 连接断开" (error 色)
  useSourceHealth: isPaused=true，timer 暂停
  自动重试:        5s 后 1 次，仍失败 → 维持错误态

单服务异常（如 SD API 超时）:
  该服务卡片: red dot + "异常" + border rgba(239,68,68,0.3) + 红色状态文字
  该服务 Sidebar: 行背景 rgba(239,68,68,0.06) + red dot
  其余服务保持正常态 → 见 §5.3 混合态

clipboard API 不可用（非 HTTPS / 权限拒绝）:
  复制诊断降级: 不调 clipboard.writeText()
  改为展开 <pre class="bg-muted text-[11px] font-mono p-3 rounded-md max-h-48 overflow-auto">
  显示完整诊断文本供用户手动复制
```

### 5.5 边界态（Edge Cases）

```
1. 全部 6 个服务下线:
   HealthGrid: 6 张卡片全部 gray dot + "未知"
   Sidebar: 全部 gray dot
   StatusBar: "⚠ 0/6 服务正常 · 6 异常"

2. 错误消息超长（>80 字符）:
   卡片 label: truncate（单行省略号）
   RightPanel ErrorLog: break-all 换行不截断
   Toast 描述: max-w-[320px] 截断
   BottomPanel 日志行: break-all 换行

3. 首次启动尚无数据:
   加载态(skeleton)持续直至首次 connectivity 响应返回

4. 并发删除同一 issue:
   前端乐观更新 + 后端 404 静默忽略 → toast.success "已删除" 或静默

5. localStorage 不可用（隐私模式）:
   Zustand persist 降级为内存存储
   设置滑块默认值回退，无 toast

6. SSE 断开:
   useSourceHealth timer 自动暂停
   所有 source 圆点变 gray
   StatusBar "⚠ 连接断开"
   不误判任何 source 为沉寂

7. Toast 复制诊断按钮完整状态机:
   默认    → "复制诊断" (secondary 样式)
   点击    → "正在复制..." (opacity-70, disabled)
   成功    → "已复制到剪贴板" (green, 1500ms 后恢复默认)
   失败    → 展开 <pre> 文本区（见 §5.4）
```

---

## 6. 响应式断点

| 断点 | 宽度 | 布局策略 |
|------|------|---------|
| Desktop Wide | ≥ 1280px | 完整布局：ActivityBar(w-12) + Sidebar(w-64) + Center + RightPanel(w-96) + BottomPanel(h-40) |
| Desktop Narrow | 1024–1279px | RightPanel 收起为可滑出抽屉（从右），底部 Tab 保留 |
| Tablet | 768–1023px | Sidebar 折叠为图标栏（仅图标 + tooltip），RightPanel 全宽覆盖 |
| Mobile | < 768px | 单列：HealthGrid 2×3，RightPanel 全屏覆盖，BottomPanel 固定底部(h-30)，底部导航替代 ActivityBar |

**关键行为**：
- 断点切换不丢失选中状态（Zustand persist）
- RightPanel 抽屉 slide-in：300ms CSS translateX
- 移动端 BottomPanel 不可拖拽

---

## 7. 动效规范

| 动效 | 属性 | duration | easing |
|------|------|----------|--------|
| RightPanel 抽屉滑入 | translateX(100% → 0) | 300ms | ease-out |
| Toast 进入 | translateY + opacity | 400ms | cubic-bezier(0.16,1,0.3,1) |
| Toast 退出 | opacity | 200ms | ease-in |
| Skeleton pulse | opacity 50% ↔ 100% | 1500ms | infinite ease-in-out |
| 卡片 hover | border-color → ring | 150ms | ease-out |
| 状态圆点切换 | background-color | 100ms | ease-out |
| Tab 切换指示条 | translateX | 150ms | ease-out |
| ErrorBoundary 淡入 | opacity 0 → 1 | 300ms | ease-out |
| 复制按钮文字恢复 | — | 1500ms delay | — |

**原则**：所有动效 ≤ 300ms（除 Toast 进入 400ms），不阻塞交互。优先 CSS transition。
