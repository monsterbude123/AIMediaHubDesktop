# Prototype: Sidebar Explorer Tab — 资源浏览器（v4 重构）

> **嵌入位置**: Workbench Sidebar → "资源" Tab
> **对应标准**: [standards/module-integration.md §2.4 SidebarTab 规范](../../../standards/module-integration.md)
> **功能**: 挂载点管理 + 扫描操作 + 03 默认挂载点 badge
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY 重构 + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A2](./UI-INTERACTION-TREE.md)

---

## 1. Sidebar 框架定位
→ Sidebar 完整框图见 [_shared/workbench-frame.md §3.3](./_shared/workbench-frame.md)
→ 本文件定义 Sidebar 内"资源"Tab 的组件实现

## 2. 默认状态（挂载点 + 默认挂载点 — 本文件独有）

```
┌─────────────────────────────┐
│ 资产管理            [折叠 ▸] │  ← SidebarHeader (h-10, 框架提供)
├─────────────────────────────┤
│ [+ 添加资产目录]             │  ← 主操作按钮 h-9 w-full
│                             │
│ ── 挂载点 (3) ──            │  ← 分组标题
│                             │
│ ⭐ 默认资产目录   [默认]    │  ← is_default badge（v4 新增）
│   /tmp/assets               │
│   1,247 项 · 已扫描         │
│   [⏸][🔄][✏️]              │  ← 编辑按钮组（无 🗑）
│                             │
│ 📁 Wallpapers               │
│   D:\Wallpapers\            │
│   987 项 · 已扫描           │
│   [⏸][🔄][✏️][🗑]          │  ← 含删除按钮
│                             │
│ 📁 ComfyUI Outputs          │
│   D:\ComfyUI\output\        │
│   180 项 · 扫描中 🔄 68%    │  ← 扫描中状态
│   ████████░░░░ [⏹]          │  ← 进度条 + 停止
│                             │
│ ─────────────────────────  │
│ 共 2,414 项                 │  ← 汇总
└─────────────────────────────┘
```

### 2.1 挂载点条目规范（本文件独有）

每行 56px（3 行：名称/路径/操作），紧凑布局：

| 维度 | 规范 |
|------|------|
| 高度 | 56px |
| 背景 | `bg-transparent hover:bg-accent` |
| 名称 | `text-sm font-medium text-foreground truncate` |
| 路径 | `text-xs text-muted-foreground truncate` |
| 间距 | `py-2 px-3` |
| 圆角 | `rounded-md` |

### 2.2 6 种状态与操作（本文件独有 — **决策 Q4 强化**）

| 状态 | 标签 | 颜色 | 可用操作按钮 |
|------|------|------|-------------|
| 已扫描 | `已扫描` | `text-muted-foreground` | 暂停/重扫/编辑/删除 |
| 扫描中 | `扫描中 🔄` | `text-primary` | 停止扫描/编辑(灰化) |
| 已暂停 | `已暂停` | `text-yellow-400` | 恢复/重扫/编辑/删除 |
| 错误 | `扫描失败 ⚠️` | `text-destructive` | 重扫/查看错误/编辑/删除 |
| 未扫描 | `未扫描` | `text-muted-foreground` | 开始扫描/编辑/删除 |
| **默认** | `默认 ⭐` | 黄图标 + 灰文字 | 暂停/重扫/编辑（无 🗑） |

**默认挂载点规则（03 增量）**：
- ⭐ 图标始终在名称左侧
- 「默认」徽标紧贴名称右侧
- 列表中**永远在最顶部**（`is_default DESC, created_at ASC`）
- 删除按钮 🗑 **永远不渲染**（前端防线）
- 后端 403 保护为第二道防线

→ 6 种状态完整详情见 [default-mount-states.md §2-7](./default-mount-states.md)

## 3. 添加/编辑挂载点对话框（本文件独有）

```
┌─────────────────────────────────────────┐
│  添加资产目录                     [✕]    │
├─────────────────────────────────────────┤
│  目录路径 *                              │
│  ┌─────────────────────────────────┐   │
│  │ D:\AIGC\outputs\          [📂]  │   │
│  └─────────────────────────────────┘   │
│  名称 (可选)                             │
│  ┌─────────────────────────────────┐   │
│  │ ComfyUI 输出目录                 │   │
│  └─────────────────────────────────┘   │
│  类型  ○ 本地目录    ○ 网络路径 (Phase 1 仅本地) │
│  ☑ 添加后立即扫描                       │
│              [取消]    [添加]            │
└─────────────────────────────────────────┘
```

- 必填项标 `*`
- 提交按钮 loading 态：spinner + "添加中..."
- 路径不存在时 inline 红色提示

## 4. 右键菜单（本文件独有 — 9 项）

```
┌──────────────────┐
│ 🔄 重新扫描       │
│ ⏸ 暂停扫描       │  ← 仅 enabled=true 时显示
│ ▶ 恢复扫描       │  ← 仅 enabled=false 时显示
│ ─────────────── │
│ ✏️ 编辑          │
│ 🗑 移除挂载       │  ← is_default=true 时禁用 + tooltip
│ ─────────────── │
│ 📋 复制路径       │
│ 📂 在资源管理器打开 │
│ 🔗 复制 base_path │  ← v4 新增
└──────────────────┘
```

→ 4 类右键菜单完整规范见 [context-menus.md §4](./context-menus.md)

## 5. 空状态 / 加载 / 错误（本文件独有）

### 5.1 空状态

```
│ 资产管理            [折叠 ▸] │
│ [+ 添加资产目录]             │
│      📂                     │
│   暂无挂载点                 │
│   添加一个本地目录 开始扫描资产 │
│   💡 提示：你也可以在 .env 中配置 DEFAULT_ASSETS_DIR 启动时自动创建默认挂载点 │
```

### 5.2 加载骨架

```
│ [░░░░░░░░░░░░░░░]            │  ← 按钮骨架
│ ── 挂载点 (3) ──            │
│ ░░░░░░░░░░░░░░░             │  ← 卡片骨架 1
│ ░░░ [░░][░░][░░][░░]        │
```

### 5.3 错误状态

```
│ [+ 添加资产目录]             │
│        ⚠️                   │
│   加载挂载点失败              │
│  [🔄 重试]                   │
│  ▸ 错误详情                   │
```

## 6. 交互说明（本文件独有）

| 元素 | 行为 | 触发 | 反馈 | 关联 Spec |
|------|------|------|------|----------|
| [+ 添加资产目录] | 弹出添加对话框 | 点击 | Dialog 居中弹出 | C1 S1 |
| 挂载点行 | hover 高亮 | 鼠标 | bg-accent | — |
| 挂载点行 | 单击 | 点击 | Gallery 应用 mount_id 过滤 | C8 |
| ⏸ 暂停 | 切换 enabled=false | 点击 | 行变「已暂停」 | C1 |
| 🔄 重扫 | 触发扫描 | 点击 | 行变「扫描中」+ 进度条 | C2 |
| ✏️ 编辑 | 弹出编辑对话框 | 点击 | Dialog | C1 |
| 🗑 删除 | 弹出确认 | 点击 | 确认对话框 | C1 + 03 S3 |
| 右键 | 弹出上下文菜单 | 右键 | 9 项菜单 | A9 |
| 默认挂载点 | 删除按钮永远不渲染 | is_default=true | 顶部 + ⭐ | 03 S4 |

## 7. 样式说明（本文件独有）

```
SidebarExplorer (flex-col, h-full)
├── HeaderArea (h-10, 框架 SidebarHeader)
├── ActionArea (p-3, border-b) → [+ 添加资产目录] 按钮 (w-full, h-9)
├── ListArea (flex-1, overflow-y-auto, p-2) → MountCard[] (56px each, gap-1)
└── FooterArea (border-t, p-2, text-xs) → "共 N 项"
```

## 8. 状态变化
→ 通用 11 状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有：默认 / 加载中 / 空 / 错误 / 添加对话框 / 编辑对话框 / 删除确认 / 右键菜单

## 9. 移交清单
→ 通用 8 项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)
→ 本文件特有：进度条样式（linear vs circular）/ 默认挂载点 ⭐ 图标颜色 / 路径超长截断

## 10. 关联 Spec
→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)
→ 本文件特定链接：
- C1 Storage Mount
- C2 Scanner
- 03-default-asset-mount
- 接入标准 §2.4 SidebarTab / §7 响应式

## 11. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | 初始版本 v3 |
| 2026-07-10 | v4 修订：默认挂载点 ⭐ 徽标 + 列表顶部 + 删除按钮隐藏 / 状态表 5→6 种 / 右键菜单 6→9 项 |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件 |
