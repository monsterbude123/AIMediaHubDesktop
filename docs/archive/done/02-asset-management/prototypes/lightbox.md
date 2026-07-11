# Prototype: Lightbox + MetadataSidebar（v4 重构）

> **渲染位置**: AssetsModuleView 内部（全屏遮罩，z-100）
> **触发方式**: 双击 / 点击 / Enter / 右键「查看详情」
> **功能**: 全屏预览 + 元数据查看 + 导航切换 + 缩略图导航
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY 重构 + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A5 + §A6](./UI-INTERACTION-TREE.md)

---

## 1. 在 Workbench 内的层级
→ Workbench 完整框图见 [_shared/workbench-frame.md §2](./_shared/workbench-frame.md)
→ 本模块差异：Lightbox 在 AssetsModuleView 内部以 `fixed inset-0 z-[100]` 渲染

## 2. 遮罩覆盖规则（**决策 Q3** — 本文件独有）

- Lightbox 遮罩覆盖 ActivityBar、Sidebar、WorkbenchTabBar、StatusBar
- **不覆盖** Tauri 窗口标题栏（OS 控件）
- Esc 关闭后回到 Gallery，ActivityBar 重新可用
- 只影响当前模块 WorkbenchArea，不阻塞其他模块 Tab 切换（关闭后回到 Gallery）

## 3. 默认状态（图片 + MetadataSidebar — 本文件独有）

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ✕                                                                        │
│ ┌────────────────────────────────────┐ ┌─────────────────────────────────┐│
│ │ ← 上一张   gen_04.png  1024×1024   │ │ [属性] [标签] [历史]            ││
│ │  2.3MB · 3/856   下一张 →          │ ├─────────────────────────────────┤│
│ │   ┌──────────────────────┐         │ │ 文件信息                       ││
│ │   │   [大图预览]           │         │ │ 名称: gen_04.png 📋          ││
│ │   │   object-contain      │         │ │ AIGC 生成信息 ⭐                ││
│ │   └──────────────────────┘         │ │ Prompt                        ││
│ │ [⬇ 下载] [📋 复制Prompt] [★ 收藏]  │ │ 标签                          ││
│ │ ── 缩略图导航 ──                  │ │ [复制 Prompt] [导出 PNG]      ││
│ │ [□][□][■][□][□][□][□][□][□]    │ │                               ││
│ └────────────────────────────────────┘ └─────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.1 预览区（左侧 flex-1 — 本文件独有）

| 元素 | 说明 |
|------|------|
| 顶部信息 | 文件名 + 尺寸 + 文件大小 + 位置/总数 |
| 左右箭头 | 圆形 48×48px 居中 |
| 媒体渲染区 | 图片: `object-contain`, 视频: HTML5 video controls |
| 底部操作栏 | 下载 + 复制 Prompt + 收藏 + 删除 (v4 新增) |
| 缩略图条 | 底部水平缩略图导航，当前 `ring-2 ring-primary` |
| 计数器 | "3 / 856" — 当前位置 / 总数 |

→ MetadataSidebar 内部详细布局见 [metadata-sidebar.md §2-9](./metadata-sidebar.md)

## 4. 4 种媒体类型差异（本文件独有）

### 4.1 视频

```
│   ┌──────────────────────┐         │
│   │   ┌────────────┐     │         │
│   │   │  ▶  视频播放  │   │         │
│   │   │  ─────○───  │     │         │
│   │   │  00:12/02:34│     │         │
│   │   └────────────┘     │         │
```

- 视频：HTML5 video controls（play/pause/seek/volume）
- 空格键播放/暂停
- → 元数据字段差异见 [metadata-sidebar.md §4](./metadata-sidebar.md)

### 4.2 音频

```
│            🎵                            │
│   ┌──────────────────────┐               │
│   │  ▶ ─────○─── 03:45   │               │
│   └──────────────────────┘               │
```

- 音频：HTML5 audio + 大图标（Phase 3 加波形图）

### 4.3 3D / 文本

```
│            📦                            │
│        3D 模型（GLB 2.0）                 │
│   [ⓘ 元数据] [⬇ 下载]                    │
```

- 3D：占位 + 文件格式图标（Phase 3 缩略图）
- 文本：直接展示文本内容

## 5. 加载 / 错误（本文件独有）

### 5.1 加载骨架

```
│ ✕                                         │
│ ┌────────────────┐ ┌─────────────────┐│
│ │   ░░░░░░░░░░       │ │ ░░░░░░░░░░      ││
│ │   ░░░░░░░░░░       │ │ ░░░░░░░░░░      ││
│ │   ░░░░░░░░░░       │ │ ░░░░░░░░░░      ││
│ │  ⟳ 正在加载...       │ │                 ││
│ └────────────────┘ └─────────────────┘│
```

### 5.2 加载错误（资产被删除 → 完整空态见 [empty-states.md §9](./empty-states.md)）

```
│       ⚠️            │
│   资产不存在或已被删除 │
│   [🔄 重新加载]      │
│  ▸ 错误详情          │
```

## 6. 键盘快捷键（本文件独有 — 10 个）

→ 完整快捷键体系见 [keyboard-shortcuts.md §4](./keyboard-shortcuts.md)

| 按键 | 行为 |
|------|------|
| `←` / `→` | 上一张 / 下一张 |
| `Esc` | 关闭 Lightbox |
| `Space` | 视频/音频播放/暂停 |
| `F` | 切换收藏 |
| `D` | 下载当前（v4 新增） |
| `Del` | 删除当前（带确认弹窗） |
| `Tab` | 焦点循环：预览 → MetadataSidebar Tab → 操作按钮 → 缩略图 |
| `Home` / `End` | 跳到第 1 张 / 最后 1 张 |
| `M` | 切换 MetadataSidebar 显示 |

## 7. 底部缩略图导航（本文件独有）

```
│ [□][□][■][□][□][□][□][□][□]    │
│  ← 滚轮翻页 →                      │
│   3 / 856                          │
```

- 高度 64px，水平滚动
- 缩略图 40×40px，当前 `ring-2 ring-primary`
- 滚动到当前时自动居中
- 滚轮可切换上一张/下一张

## 8. 删除确认弹窗（本文件独有）

```
┌─────────────────────────────┐
│  确认删除                  [✕] │
│  ⚠️ 确认删除以下资产？        │
│  📁 gen_04.png              │
│  /Wallpapers/gen_04.png     │
│  2.3 MB · 2026-07-06 18:32  │
│  此操作不可撤销。              │
│         [取消]    [删除]      │
└─────────────────────────────┘
```

## 9. 样式规范（本文件独有）

| 元素 | 令牌 |
|------|------|
| 全屏遮罩 | `fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm` |
| 预览区 | `flex-1 flex items-center justify-center relative` |
| 箭头按钮 | `absolute top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-card/80 hover:bg-card` |
| 关闭按钮 | `absolute top-4 right-4 w-8 h-8 rounded-full bg-card/80 hover:bg-card` |
| 顶部信息栏 | `absolute top-0 left-0 right-0 h-12 px-4 flex items-center gap-4 bg-gradient-to-b from-background/60 to-transparent` |
| 缩略图条 | `absolute bottom-0 left-0 right-0 h-16 flex items-center justify-center gap-2 bg-background/60 overflow-x-auto` |
| 缩略图项 | `flex-shrink-0 w-10 h-10 rounded border-2 border-border hover:border-primary cursor-pointer object-cover` |
| 缩略图当前 | `border-primary ring-2 ring-primary/30` |
| MetadataSidebar | `w-80 bg-card border-l border-border overflow-y-auto flex-shrink-0` |

### 9.1 动画（本文件独有）

| 动画 | 描述 | 时长 |
|------|------|------|
| 打开 | `animate-in fade-in zoom-in-95` | 200ms |
| 关闭 | `animate-out fade-out zoom-out-95` | 150ms |
| 切换图片 | `slide-x` | 250ms |
| MetadataSidebar 滑入 | `slide-in-from-right` | 200ms |
| 删除弹窗 | `fade-in + zoom-in-95` | 200ms |

## 10. 交互说明（本文件独有）

→ 通用交互见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有交互：

| 元素 | 行为 | 触发 | 关联 Spec |
|------|------|------|----------|
| AssetCard | 打开 Lightbox | 单击/双击/Enter | C6 |
| AssetCard | focus 在 sidebar | 双击 | C6 |
| 右键「查看详情」 | 打开 Lightbox | 右键 | A9 |
| 关闭按钮 [✕] | 关闭 | 点击 | — |
| 背景遮罩 | 关闭 | 点击 | — |
| 上一张按钮 / ← | 切换 | 点击/键盘 | C6 + A8 |
| 缩略图项 | 跳到指定 | 点击 | C6 |
| 滚轮 | 上下翻页 | 滚动 | C6 + A8 |
| Esc | 关闭 | 键盘 | A8 |
| F | 切换收藏 | 键盘 | C9 + A8 |
| D | 下载 | 键盘 | A8 |
| Del | 删除 | 键盘 | C10 + A8 |

## 11. 状态变化
→ 通用 11 状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有：打开（图片/视频/音频/3D/文本）/ 加载中 / 加载错误 / 无 AIGC / 删除确认

## 12. 移交清单
→ 通用 8 项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)
→ 本文件特有：关闭按钮位置 / 缩略图尺寸 / 计数器位置 / 切换动画曲线

## 13. 关联 Spec
→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)
→ 本文件特定链接：
- C6 Lightbox + Detail
- C9 Favorites
- C10 Batch Operations
- 接入标准 §7

## 14. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | 初始版本 v3 |
| 2026-07-10 | v4 修订：操作按钮新增 [Del] / 键盘快捷键 5→10 / 缩略图导航增强 / 删除确认弹窗独立线框 |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件 |
