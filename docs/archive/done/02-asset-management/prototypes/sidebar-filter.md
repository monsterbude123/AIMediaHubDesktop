# Prototype: Sidebar Filter Tab — 筛选面板（v4 重构）

> **嵌入位置**: Workbench Sidebar → "筛选" Tab
> **对应标准**: [standards/module-integration.md §2.4 SidebarTab 规范](../../../standards/module-integration.md)
> **功能**: 类型筛选 + 收藏筛选 + 挂载点筛选 + 标签占位
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY 重构 + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A3](./UI-INTERACTION-TREE.md)

---

## 1. Sidebar 框架定位
→ Sidebar 完整框图见 [_shared/workbench-frame.md §3.3](./_shared/workbench-frame.md)
→ 本文件定义 Sidebar 内"筛选"Tab 的组件实现

## 2. 默认状态（本文件独有）

```
┌─────────────────────────────┐
│ 资产管理            [折叠 ▸] │  ← SidebarHeader
├─────────────────────────────┤
│ 状态                        │
│ ☑ ⭐ 仅收藏 (8)              │  ← C9 单 toggle
│                             │
│ 类型                        │
│ ☑ 🖼️ 图片      (900)        │
│ ☑ 🎬 视频      (200)        │
│ ☐ 🎵 音频      (0)          │
│ ☐ 📄 文档      (147)        │
│ ☐ 📦 3D 模型   (12)         │
│                             │
│ 挂载点                      │  ← v4 新增：C8 mount_id 维度
│ ○ 全部                      │
│ ● 默认资产目录 ⭐            │
│ ○ Wallpapers                │
│ ○ ComfyUI Outputs           │
│                             │
│ 标签                        │  ← Phase 2 占位
│ ┌─────────────────────────┐ │
│ │ 🏷 标签筛选将在 Phase 2  │ │
│ │   接入标签系统后实现      │ │
│ └─────────────────────────┘ │
│                             │
│ ────────────────────────   │
│ [清除所有筛选]              │
└─────────────────────────────┘
```

## 3. 4 个分组（本文件独有）

### 3.1 状态组（C9）

- 单选 toggle：`☑ ⭐ 仅收藏` → URL `?favorite_only=true`
- 计数：当前挂载点下收藏资产数

### 3.2 类型组（C8）

| 元素 | Lucide 图标 | 筛选值 | 默认 |
|------|-----------|--------|------|
| ☑ 🖼️ 图片 | `Image` | `image` | ✅ |
| ☑ 🎬 视频 | `Video` | `video` | ✅ |
| ☐ 🎵 音频 | `Music` | `audio` | ☐ |
| ☐ 📄 文档 | `FileText` | `text` | ☐ |
| ☐ 📦 3D 模型 | `Box` | `3d_model` | ☐ |

- 多选 checkbox，URL `?file_type=image,video`
- 计数：当前筛选条件下该类型资产数（实时）
- 全部取消 = 不显示任何资产（空匹配结果）

### 3.3 挂载点组（C8 mount_id — 本文件独有）

- 单选（v4 决策：单选更简单）
- 默认挂载点标 ⭐
- 仅显示 `enabled=true` 的挂载点
- URL `?mount_id=xxx`

### 3.4 标签组（Phase 2 占位）

```
┌─────────────────────────────┐
│ 🏷 标签筛选将在 Phase 2       │
│   接入标签系统后实现          │
└─────────────────────────────┘
```

- 灰色斜体 `text-xs text-muted-foreground/50 italic p-2`
- 不影响 URL 状态
- 未来：tag chips + 多选 + AND 逻辑

## 4. 清除筛选（本文件独有）

点击 `[清除所有筛选]` → 重置：
- 类型：全选（图片 + 视频）
- 收藏：关闭
- 挂载点：全部
- 搜索：空
- 排序：日期最新
- 视图：网格

URL 同步：清除所有 query params，回到根路径

## 5. 加载骨架屏（本文件独有）

```
│ 状态                        │
│ ░░░░░░░░░░░░░              │
│ 类型                        │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ 挂载点                      │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ ░░░░░░░░░░░░               │
│ [清除所有筛选]              │
```

## 6. 交互说明（本文件独有）

| 元素 | 行为 | 触发 | 反馈 | 关联 Spec |
|------|------|------|------|----------|
| 仅收藏 checkbox | 切换 | 点击 | Gallery 过滤 | C9 S1 |
| 类型 checkbox | 切换 | 点击 | Gallery 过滤 | C8 S2 |
| 挂载点 radio | 切换 | 点击 | Gallery 过滤 | C8 I2 |
| 清除所有筛选 | 重置全部 | 点击 | URL 清空 | — |
| 计数 | 实时更新 | store 变化 | 数字变化 | C8 I1 |

## 7. 样式说明（本文件独有）

```
SidebarFilter (flex-col, h-full)
├── HeaderArea (h-10, 框架 SidebarHeader)
├── ScrollArea (flex-1, overflow-y-auto, p-3)
│   ├── 状态组 (mb-4)
│   ├── 类型组 (mb-4)
│   ├── 挂载点组 (mb-4)
│   └── 标签组 (mb-4, 占位)
└── FooterArea (border-t, p-3) → [清除所有筛选]
```

| 元素 | 令牌 |
|------|------|
| 分组标题 | `text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2` |
| Checkbox 行 | `flex items-center gap-2 py-1.5 px-2 hover:bg-accent rounded cursor-pointer` |
| Radio 行 | `flex items-center gap-2 py-1.5 px-2 hover:bg-accent rounded cursor-pointer` |
| 计数 | `text-xs text-muted-foreground ml-auto` |
| 清除按钮 | `w-full text-sm text-muted-foreground hover:text-destructive` |

## 8. 状态变化
→ 通用 11 状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有：默认 / 加载中 / 无挂载点

## 9. 移交清单
→ 通用 8 项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)
→ 本文件特有：单选 vs 多选（挂载点）/ 类型图标风格（实心 vs 线框）/ 计数格式 / 清除按钮位置

## 10. 关联 Spec
→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)
→ 本文件特定链接：
- C8 Search & Filter
- C9 Favorites
- 接入标准 §2.4 / §7

## 11. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | 初始版本 v3 |
| 2026-07-10 | v4 修订：新增「状态」分组（仅收藏 toggle）/ 新增「挂载点」单选组 / 类型图标明确为 Lucide |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件 |
