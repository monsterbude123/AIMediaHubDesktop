# Prototype: Sidebar Filter Tab — 筛选面板

> **嵌入位置**: Workbench Sidebar → "筛选" Tab
> **对应标准**: `module-integration-standard.md` §2.4 SidebarTab 规范
> **功能**: 类型筛选 + 标签筛选（占位）+ 模型筛选（占位）
> **日期**: 2026-07-07 | **版本**: v3

---

## 1. 默认状态

```
┌─────────────────────────────┐
│ 资产管理            [折叠 ▸] │  ← SidebarHeader
├─────────────────────────────┤
│                             │
│ 类型                        │
│ ┌─────────────────────────┐ │
│ │ ☑ 🖼️ 图片      (900)   │ │
│ │ ☑ 🎬 视频      (200)   │ │
│ │ ☐ 🎵 音频      (0)     │ │
│ │ ☐ 📄 文档      (147)   │ │
│ │ ☐ 📦 3D 模型   (12)    │ │
│ └─────────────────────────┘ │
│                             │
│ 标签                        │  ← Phase 2 实现，当前占位
│ ┌─────────────────────────┐ │
│ │ 角色 (340)  场景 (200)  │ │
│ │ 写实 (180)  动漫 (120)  │ │
│ │ 人物 (90)   风景 (45)   │ │
│ └─────────────────────────┘ │
│                             │
│ [清除所有筛选]              │
└─────────────────────────────┘
```

---

## 2. 类型筛选交互

| 行为 | 说明 |
|------|------|
| 点击 checkbox | 切换该类型的可见性 |
| 全部取消 | Gallery 显示空结果（非错误） |
| 计数实时更新 | 数字反映当前挂载点下该类型资产数 |
| 类型图标 | 使用 Lucide 图标: `Image`, `Video`, `Music`, `FileText`, `Box` |

### 类型映射

| 类型 | Lucide 图标 | 筛选值 |
|------|-----------|--------|
| 图片 | `Image` | `image` |
| 视频 | `Video` | `video` |
| 音频 | `Music` | `audio` |
| 文档 | `FileText` | `document` |
| 3D 模型 | `Box` | `3d` |

---

## 3. 标签筛选（Phase 2 占位）

当前展示为灰色占位区：

```
┌─────────────────────────────┐
│ 标签                        │
│ ┌─────────────────────────┐ │
│ │ 🏷 标签筛选将在 Phase 2  │ │
│ │   接入标签系统后实现      │ │
│ └─────────────────────────┘ │
```

Phase 2 目标：从 TagStore 读取标签列表，点击 toggle 选中（AND 逻辑）。

---

## 4. 清除筛选

点击 `[清除所有筛选]` → 重置所有 checkbox 为选中 + 清除标签选择。

---

## 5. 样式规范（主题令牌）

| 元素 | 令牌 |
|------|------|
| 分组标题 | `text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2` |
| Checkbox 行 | `flex items-center gap-2 py-1.5 px-2 hover:bg-accent rounded cursor-pointer` |
| Checkbox 选中 | `text-primary` |
| 计数 | `text-xs text-muted-foreground ml-auto` |
| 标签 chip | `inline-flex px-2 py-0.5 text-xs bg-muted rounded-full` |
| 标签 chip hover | `hover:bg-accent cursor-pointer` |
| 标签 chip 选中 | `bg-primary/20 text-primary` |
| 清除按钮 | `w-full text-sm text-muted-foreground hover:text-destructive mt-2` |
| 分组间距 | `mb-4` |
| 占位区 | `text-xs text-muted-foreground/50 italic p-2` |
