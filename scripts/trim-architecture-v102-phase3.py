#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V10.2 阶段 3 精简 - §3.3 设计 Token + §3.4 状态管理"""
import sys

PATH = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(PATH, 'r', encoding='utf-8') as f:
    text = f.read()

original_lines = len(text.splitlines())
print(f"Original lines: {original_lines}")

# ========== 精简 §3.3 设计 Token ==========
# 删除 CSS 变量块（L290-307）
old_33_section = """### 3.3 设计 Token — OKLCH 色彩系统 + 暗色优先

采纳 REASONIX 的 OKLCH 色彩系统与"工业克制"风格（ADR-021）。核心原则：

- **暗色默认 + 亮色覆盖**：创作者长时间盯屏幕，暗色减少眼疲劳
- **面板层次靠背景色而非阴影**：`bg → bg-soft → bg-elev → bg-elev-2` 四级递进
- **单色 Lucide 图标**：已有依赖 `lucide-react`，标签可半彩色区分维度

```css
:root {
  --bg: oklch(0.15 0.01 260);
  --bg-soft: oklch(0.18 0.01 260);
  --bg-elev: oklch(0.22 0.01 260);
  --bg-elev-2: oklch(0.26 0.01 260);
  --fg: oklch(0.90 0.01 260);
  --fg-dim: oklch(0.65 0.01 260);
  --fg-faint: oklch(0.45 0.01 260);
  --accent: oklch(0.65 0.20 260);
  --accent-soft: oklch(0.25 0.10 260);
  /* AIGCMediaDesktop 专属扩展 */
  --asset-card-bg: oklch(0.16 0.01 260);
  --tag-chip-bg: oklch(0.22 0.08 200);
  --task-processing: oklch(0.60 0.15 220);
  --task-completed: oklch(0.55 0.20 150);
  --task-failed: oklch(0.55 0.20 25);
}
```

**主题策略**: 3 套主题（Dark / Light / Aubergine），3 级字号缩放（小/标准/大）。"""

new_33_section = """### 3.3 设计 Token — OKLCH 色彩系统 + 暗色优先

采纳 REASONIX 的 OKLCH 色彩系统与"工业克制"风格（ADR-021）。核心原则：
- **暗色默认 + 亮色覆盖**：创作者长时间盯屏幕，暗色减少眼疲劳
- **面板层次靠背景色而非阴影**：`bg → bg-soft → bg-elev → bg-elev-2` 四级递进（OKLCH 260 hue）
- **单色 Lucide 图标**：依赖 `lucide-react`，标签可半彩色区分维度

**核心变量**（OKLCH 格式，hue=260 蓝灰）：`--bg` (0.15) / `--bg-soft` (0.18) / `--bg-elev` (0.22) / `--bg-elev-2` (0.26) / `--fg` (0.90) / `--fg-dim` (0.65) / `--fg-faint` (0.45) / `--accent` (0.65, 0.20) / `--accent-soft` (0.25, 0.10)。

**AIGC 专属扩展**：`--asset-card-bg` / `--tag-chip-bg` (200 hue) / `--task-processing` (220) / `--task-completed` (150 绿) / `--task-failed` (25 红)。

**主题策略**: 3 套主题（Dark / Light / Aubergine），3 级字号缩放（小/标准/大）。"""

if old_33_section in text:
    text = text.replace(old_33_section, new_33_section, 1)
    print("  ✅ §3.3 设计 Token 精简")
else:
    print("  ❌ §3.3 未找到")

# ========== 精简 §3.4 状态管理 ==========
# 删除大 ASCII 图
old_34_section = """### 3.4 状态管理 — 5 Store 拆分

依据 ADR-020，采用 Zustand 5 Store 拆分策略，避免交叉重渲染：

```
┌───────────────────────────────────────────────────────────────┐
│                   Zustand Store 拆分                           │
│                                                               │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ layout.ts         │  │ assetCache.ts    │                  │
│  │ (纯几何状态)       │  │ (资产缓存)        │                  │
│  │ ─────────────────│  │ ──────────────── │                  │
│  │ assetPanelWidth   │  │ entries: Map     │                  │
│  │ agentPanelWidth   │  │ activeAssetId    │                  │
│  │ detailPanelWidth  │  │ maxDomTabs: 3    │                  │
│  │ bottomPanelHeight │  │ LRU 淘汰         │                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                               │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ panels.ts         │  │ assetTabs.ts     │                  │
│  │ (面板状态)         │  │ (资产Tab)        │                  │
│  │ ─────────────────│  │ ──────────────── │                  │
│  │ bottomPanelOpen   │  │ openAssets[]     │                  │
│  │ bottomPanelTab    │  │ activeAsset      │                  │
│  │ detailPanelTab    │  │ dirtyFlags       │                  │
│  │ titleBarMode      │  │ previewCache     │                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                               │
│  ┌──────────────────┐                                         │
│  │ taskStore.ts      │  ← @tanstack/react-query 管理          │
│  │ (任务队列数据)     │     SSE 实时更新 + 乐观更新             │
│  └──────────────────┘                                         │
└───────────────────────────────────────────────────────────────┘
```

| Store | 职责 | 技术 |
|-------|------|------|
| `layout.ts` | 面板宽度/高度等纯几何状态 | Zustand |
| `assetCache.ts` | 资产元数据缓存，LRU 淘汰，DOM 缓存策略 | Zustand |
| `panels.ts` | 面板展开/折叠、Tab 切换、TitleBar 模式 | Zustand |
| `assetTabs.ts` | 打开的资产 Tab 列表、活跃 Tab、脏标记 | Zustand |
| `taskStore.ts` | 任务队列数据，SSE 实时更新 | `@tanstack/react-query` |

**DOM 缓存策略**: 活跃 Tab `display:block` 完整渲染；后台 Tab（最多 2 个）`display:none` 保留 DOM；冷 Tab（其余）卸载 DOM 保留元数据，切换时重建。"""

new_34_section = """### 3.4 状态管理 — 5 Store 拆分

依据 ADR-020，采用 Zustand 5 + React Query 拆分策略，避免交叉重渲染：

| Store | 职责 | 关键字段 | 技术 |
|-------|------|----------|------|
| `layout.ts` | 纯几何状态 | `assetPanelWidth` / `agentPanelWidth` / `detailPanelWidth` / `bottomPanelHeight` | Zustand |
| `assetCache.ts` | 资产元数据缓存（LRU + DOM 缓存策略）| `entries: Map` / `activeAssetId` / `maxDomTabs: 3` | Zustand |
| `panels.ts` | 面板展开/折叠 + Tab 切换 + TitleBar 模式 | `bottomPanelOpen` / `bottomPanelTab` / `detailPanelTab` / `titleBarMode` | Zustand |
| `assetTabs.ts` | 打开的资产 Tab + 活跃 Tab + 脏标记 | `openAssets[]` / `activeAsset` / `dirtyFlags` / `previewCache` | Zustand |
| `taskStore.ts` | 任务队列数据（SSE 实时更新 + 乐观更新）| 委托给 React Query | `@tanstack/react-query` |

**DOM 缓存策略**: 活跃 Tab `display:block` 完整渲染；后台 Tab（最多 2 个）`display:none` 保留 DOM；冷 Tab（其余）卸载 DOM 保留元数据，切换时重建。"""

if old_34_section in text:
    text = text.replace(old_34_section, new_34_section, 1)
    print("  ✅ §3.4 状态管理精简")
else:
    print("  ❌ §3.4 未找到")

# ========== 写回 ==========
new_lines = len(text.splitlines())
print(f"\nNew lines: {new_lines} (was {original_lines}, removed {original_lines - new_lines})")

with open(PATH, 'w', encoding='utf-8') as f:
    f.write(text)

# 验证 BOM
with open(PATH, 'rb') as f:
    raw = f.read()
print(f"\nFirst 3 bytes: {raw[:3].hex().upper()}")
if raw[:3] == b'\xef\xbb\xbf':
    print("  ❌ BOM PRESENT!")
    sys.exit(1)
else:
    print("  ✅ No BOM")
