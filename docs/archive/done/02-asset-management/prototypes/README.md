# 02-Asset-Management 原型索引（v4.1 重构）

> **目的**: 资产管理模块（02）+ 默认挂载点（03）全部 UI/UX 原型文件的导航与分类
> **版本**: v4.1（2026-07-10 DELTA ONLY + 路径修正）| **基础**: UI-INTERACTION-TREE.md（15 交互区 + 7 决策 + 11 状态）+ `_shared/` 5 个公共文件
> **阅读路径**: 用户/审阅者只需读 UI-INTERACTION-TREE.md + 本 README.md + `_shared/` 即可获得全部设计意图

---

## 1. 总览

### 1.1 v4.1 公共文件（5 个，新提取 — 引用代替复制）

| # | 公共文件 | 作用 | 引用方 |
|:-:|---------|------|-------|
| 0 | [_shared/workbench-frame.md](./_shared/workbench-frame.md) | Workbench 完整框图 + 5 槽位契约 | 所有原型 |
| 0 | [_shared/state-table-template.md](./_shared/state-table-template.md) | 11 个通用状态 × {触发条件/线框图差异/数据需求} | 所有原型 |
| 0 | [_shared/handoff-checklist.md](./_shared/handoff-checklist.md) | 8 项通用待定（hover/间距/颜色/动画/圆角等） | 所有原型 |
| 0 | [_shared/z-index-layers.md](./_shared/z-index-layers.md) | 0-130 层级统一规范 | 所有原型 |
| 0 | [_shared/related-specs.md](./_shared/related-specs.md) | C1-C10 + 03 + 接入标准链接索引 | 所有原型 |

### 1.2 业务原型文件清单（v4.1 完整 12 个原型 + 1 交互树）

| # | 原型文件 | 嵌入位置 | 状态 | 优先级 |
|:-:|---------|---------|:----:|:-----:|
| 0 | [UI-INTERACTION-TREE.md](./UI-INTERACTION-TREE.md) | （设计基础） | ✅ v1.0 | P0 |
| 1 | [assets-module-view.md](./assets-module-view.md) | WorkbenchArea | ✅ v4.1 | P0 |
| 2 | [sidebar-explorer.md](./sidebar-explorer.md) | Sidebar 资源 Tab | ✅ v4.1 | P0 |
| 3 | [sidebar-filter.md](./sidebar-filter.md) | Sidebar 筛选 Tab | ✅ v4.1 | P0 |
| 4 | [lightbox.md](./lightbox.md) | AssetsModuleView 内 z-100 | ✅ v4.1 | P0 |
| 5 | [metadata-sidebar.md](./metadata-sidebar.md) | Lightbox 右侧 w-80 | ✅ v4.1 | P0 |
| 6 | [scan-states.md](./scan-states.md) | Gallery 顶部 / Toast / 横幅 | ✅ v4.1 | P1 |
| 7 | [batch-states.md](./batch-states.md) | Gallery + BatchToolbar | ✅ v4.1 | P1 |
| 8 | [empty-states.md](./empty-states.md) | Gallery / Lightbox / Scan | ✅ v4.1 | P0 |
| 9 | [responsive-breakpoints.md](./responsive-breakpoints.md) | 全模块（xs/sm/md+） | ✅ v4.1 | P0 |
| 10 | [keyboard-shortcuts.md](./keyboard-shortcuts.md) | 全模块（5 大作用域） | ✅ v4.1 | P1 |
| 11 | [context-menus.md](./context-menus.md) | 4 类右键触发 | ✅ v4.1 | P0 |
| 12 | [default-mount-states.md](./default-mount-states.md) | Sidebar 资源 Tab（03 增量） | ✅ v4.1 | P0 |

### 1.3 已废弃文件（保留作历史参考）

| 文件 | 状态 | 替代 |
|------|:----:|------|
| [assets-page.md](./assets-page.md) | ⚠️ 已废弃（v1 旧版） | assets-module-view.md + sidebar-explorer.md + sidebar-filter.md + lightbox.md |
| [gallery.md](./gallery.md) | ⚠️ 已废弃（v3 指针文件） | 本 README.md |

---

## 2. 按 Workbench 嵌入位置分类

```
Workbench 框架
├── ActivityBar (48px)             → 见 [responsive-breakpoints.md §3.1](./responsive-breakpoints.md)
├── Sidebar (260px)
│   ├── Header (h-10, 框架)        → 「资产管理」+ [折叠 ▸]
│   ├── TabBar (h-9, 框架)         → [资源] [筛选]
│   ├── 资源 Tab
│   │   ├── [+ 添加资产目录]        → [sidebar-explorer.md §3](./sidebar-explorer.md)
│   │   ├── 挂载点卡片              → [sidebar-explorer.md §2-4](./sidebar-explorer.md) + [default-mount-states.md](./default-mount-states.md)
│   │   └── 右键菜单                → [context-menus.md §4](./context-menus.md)
│   └── 筛选 Tab
│       ├── 状态组（仅收藏）        → [sidebar-filter.md §2.1](./sidebar-filter.md)
│       ├── 类型组                  → [sidebar-filter.md §2.2](./sidebar-filter.md)
│       ├── 挂载点组                → [sidebar-filter.md §2.3](./sidebar-filter.md)
│       ├── 标签组（Phase 2 占位）  → [sidebar-filter.md §2.4](./sidebar-filter.md)
│       └── [清除所有筛选]          → [sidebar-filter.md §4](./sidebar-filter.md)
├── WorkbenchTabBar                → [📦 资产管理] [🤖 AI服务] [✕]
├── WorkbenchArea (flex-1)         → AssetsModuleView
│   ├── ModuleToolbar (h-10)
│   │   ├── SearchInput            → [assets-module-view.md §3.5](./assets-module-view.md) URL 同步
│   │   ├── TypeDropdown / SortDropdown / ViewToggle
│   │   ├── ScanButton / StopScanButton
│   │   ├── RefreshButton
│   │   └── SelectionModeButton     → [batch-states.md §2](./batch-states.md)
│   └── GalleryArea
│       ├── ScanProgressBanner     → [scan-states.md](./scan-states.md) 8 种状态
│       ├── AssetGrid / AssetList  → [assets-module-view.md §3-4](./assets-module-view.md)
│       ├── EmptyState (9 种)      → [empty-states.md](./empty-states.md)
│       ├── LoadingSkeleton
│       ├── ErrorState
│       ├── BatchToolbar (fixed bottom, z-40)  → [batch-states.md §3](./batch-states.md)
│       └── Lightbox (z-100)
│           ├── 预览区 (flex-1)
│           │   ├── 顶部信息栏      → [lightbox.md §2.1](./lightbox.md)
│           │   ├── 左右箭头        → [lightbox.md §2.1](./lightbox.md)
│           │   ├── 媒体渲染区      → [lightbox.md §3-5](./lightbox.md)
│           │   ├── 底部操作栏      → [lightbox.md §2.1](./lightbox.md)
│           │   ├── 缩略图条        → [lightbox.md §10](./lightbox.md)
│           │   └── 右键菜单        → [context-menus.md §5](./context-menus.md)
│           ├── MetadataSidebar (w-80)
│           │   ├── [属性] Tab      → [metadata-sidebar.md §2-7](./metadata-sidebar.md)
│           │   ├── [标签] Tab      → [metadata-sidebar.md §8](./metadata-sidebar.md)
│           │   └── [历史] Tab      → [metadata-sidebar.md §9](./metadata-sidebar.md)
│           └── 删除确认弹窗        → [lightbox.md §11](./lightbox.md)
└── StatusBar                       → 见 [_shared/workbench-frame.md §3.5](./_shared/workbench-frame.md)
```

---

## 3. 按能力（Capability）分类

| Capability | 关联原型文件 | 优先级 |
|------------|-------------|:-----:|
| **C1** Storage Mount | sidebar-explorer.md + default-mount-states.md + assets-module-view.md §8 | P0 |
| **C2** Scanner | sidebar-explorer.md + scan-states.md | P0/P1 |
| **C3** Metadata | metadata-sidebar.md | P0 |
| **C4** Thumbnail | assets-module-view.md §3.1（卡片规范） | P0 |
| **C5** Gallery + Browse | assets-module-view.md + sidebar-filter.md | P0 |
| **C6** Lightbox + Detail | lightbox.md + metadata-sidebar.md | P0 |
| **C7** AIGC Auto-Register | metadata-sidebar.md §2（AIGC 区域）+ assets-module-view.md §3.1（徽标） | P0 |
| **C8** Search & Filter | sidebar-filter.md + assets-module-view.md §3.5 + empty-states.md §3 | P0 |
| **C9** Favorites | sidebar-filter.md §2.1 + assets-module-view.md §3.1 + context-menus.md §2 | P0 |
| **C10** Batch Operations | batch-states.md + assets-module-view.md §9 | P1 |
| **03** Default Mount | default-mount-states.md + sidebar-explorer.md §2.2 | P0 |

---

## 4. 按状态（State）分类

> 完整状态变化见 [_shared/state-table-template.md §2](./_shared/state-table-template.md) 11 个核心状态，UI-INTERACTION-TREE.md §A10 汇总。

| 状态 | 原型文件 |
|------|---------|
| 默认有资产 | assets-module-view.md §3 |
| 加载中 | assets-module-view.md §5 + scan-states.md §3 |
| 空数据（未挂载） | empty-states.md §2 |
| 空数据（无资产） | empty-states.md §3 |
| 空匹配结果 | empty-states.md §4-7 |
| 错误 | assets-module-view.md §7 + scan-states.md §8 |
| 扫描中 | scan-states.md §3-5 |
| 扫描完成 | scan-states.md §6-7 |
| 扫描错误 | scan-states.md §8 |
| 批量选择 | batch-states.md §3-5 |
| Lightbox | lightbox.md §2-5 + metadata-sidebar.md |

---

## 5. 按断点（Breakpoint）分类

| 断点 | 原型文件 | 章节 |
|------|---------|------|
| xs (< 640px) | responsive-breakpoints.md | §4 |
| sm (640-1023px) | responsive-breakpoints.md | §3 |
| md+ (≥ 1024px) | responsive-breakpoints.md | §2 |

---

## 6. 按交互类型分类

### 6.1 鼠标交互
- 单击 / 双击 / 长按 / 拖拽（Phase 2）/ hover / 右键 → 见各组件
- 滚轮（Lightbox 翻页）→ [lightbox.md §10](./lightbox.md)
- 拖拽选择（批量模式） → [batch-states.md §2](./batch-states.md)

### 6.2 键盘交互
- 全局快捷键 → [keyboard-shortcuts.md §1](./keyboard-shortcuts.md)
- Gallery 快捷键 → [keyboard-shortcuts.md §2](./keyboard-shortcuts.md)
- Lightbox 快捷键 → [keyboard-shortcuts.md §4](./keyboard-shortcuts.md)
- 选择模式快捷键 → [keyboard-shortcuts.md §6](./keyboard-shortcuts.md)
- 帮助弹窗 → [keyboard-shortcuts.md §10](./keyboard-shortcuts.md)

### 6.3 触摸交互（xs/sm）
- 单击 / 双击 / 长按 200ms（批量选择）/ 长按 500ms（右键菜单）→ [context-menus.md §11](./context-menus.md) + [batch-states.md §2](./batch-states.md)
- 双指缩放（Lightbox）→ [lightbox.md §4](./lightbox.md)

---

## 7. 设计令牌（Design Tokens）

| 类别 | 令牌文件 |
|------|---------|
| 颜色 / 字体 / 间距 | 见 [standards/module-integration.md §1](../../../standards/module-integration.md) |
| 紧凑模式规范 | [standards/module-integration.md §7.2](../../../standards/module-integration.md) |
| 响应式契约 | [standards/module-integration.md §7.3](../../../standards/module-integration.md) |
| 卡片规范 | assets-module-view.md §3.3 |
| Lightbox 样式 | lightbox.md §12 |
| 菜单样式 | context-menus.md §7 |
| 状态颜色 | scan-states.md §11 + default-mount-states.md §3-7 |
| z-index 层级 | [_shared/z-index-layers.md](./_shared/z-index-layers.md) |

---

## 8. 阅读路径建议

### 8.1 新人入门（30 分钟）

1. [UI-INTERACTION-TREE.md](./UI-INTERACTION-TREE.md)（30 分钟）— 全局设计意图
2. [assets-module-view.md](./assets-module-view.md)（10 分钟）— 主视图
3. [sidebar-explorer.md](./sidebar-explorer.md)（5 分钟）— Sidebar 资源
4. [lightbox.md](./lightbox.md)（5 分钟）— Lightbox

### 8.2 实施工程师

1. [responsive-breakpoints.md](./responsive-breakpoints.md) — 断点契约
2. [keyboard-shortcuts.md](./keyboard-shortcuts.md) — 键盘实现约束
3. [context-menus.md](./context-menus.md) — 右键菜单规范
4. [_shared/z-index-layers.md](./_shared/z-index-layers.md) — 层级契约
5. 各组件原型的 §「样式说明」/「交互说明」章节

### 8.3 设计师 / UI 审阅

1. [empty-states.md](./empty-states.md) — 9 种空状态视觉
2. [scan-states.md](./scan-states.md) — 8 种扫描状态视觉
3. [batch-states.md](./batch-states.md) — 4 种批量状态视觉
4. [default-mount-states.md](./default-mount-states.md) — 6 种挂载点状态

---

## 9. 与上游/下游文档关系

```
v4.1 原型（本目录）
  ↑
_shared/ 5 个公共文件（workbench-frame / state-table / handoff / z-index / related-specs）
  ↑
UI-INTERACTION-TREE.md（设计基础）
  ↑
standards/module-integration.md §7（响应式 + 紧凑 UI 标准，权威）
  ↓
v4.1 原型（本目录）
  ↓
C1-C10 Spec（各能力规范）
  ↓
schema.sql（数据模型）
```

---

## 10. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | v3 原型（4 文件）— 初始版本，已废弃 |
| 2026-07-10 | v4 完整化 — 5 文件修订 + 7 文件新增 + 1 交互树 + 本 README 索引 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]** 新增 README 索引文件，整合全部 12 个 v4 原型 + UI-INTERACTION-TREE.md |
| 2026-07-10 | **v4.1 重构（DELTA ONLY + 路径修正）**：提取 5 个 `_shared/` 公共文件 + 修正 `10-app-shell/module-integration-standard.md` → `standards/module-integration.md` 过期路径 + 引用代替复制减少 ~40% 行数 |

---

## 11. 关联文档

- [UI-INTERACTION-TREE.md](./UI-INTERACTION-TREE.md) — 设计基础
- [standards/module-integration.md](../../../standards/module-integration.md) — 模块接入标准（权威）
- [_shared/workbench-frame.md](./_shared/workbench-frame.md) — Workbench 5 槽位完整框图
- [02-asset-management proposal](../proposal.md) — 变更提案
- [02-asset-management reports](../reports/) — 报告目录
- [03-default-asset-mount spec](../../03-default-asset-mount/spec.md) — 默认挂载点规范
- [docs/modules/01-asset-management.md](../../../modules/01-asset-management.md) — 模块权威文档
