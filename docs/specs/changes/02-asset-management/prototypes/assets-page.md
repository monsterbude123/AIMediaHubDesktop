# Prototype: AssetsPage 完整页面布局（v1 — 已废弃）

> ⚠️ **本文件已废弃。** 旧版采用"模块自带 Sidebar + 独立 TopBar + 三栏布局"，与 `module-integration-standard.md` 不兼容。
>
> **请使用新版原型（v3，对齐 Workbench 框架）**: `assets-module-view.md` + `sidebar-explorer.md` + `sidebar-filter.md` + `lightbox.md`

---

> 旧版内容保留在此下方，仅供历史参考。

---

## 1. 页面信息架构

```
AssetsPage
├── TopBar（固定顶部）
│   ├── Logo / 页面标题 "资产管理"
│   ├── SearchBar（全局搜索，C8）
│   └── GlobalActions（扫描、上传、设置）
├── MainLayout（flex, h-[calc(100vh-64px)]）
│   ├── AssetSidebar（左侧 220px）
│   │   ├── MountTree（C1，文件夹树/挂载点列表）
│   │   ├── TypeFilter（C8，类型筛选 checkbox）
│   │   ├── TagCloud（占位，建议 Phase 2 对齐）
│   │   └── ScanStatus（扫描状态/上次扫描时间）
│   ├── AssetGallery（中间 flex-1）
│   │   ├── AssetToolbar
│   │   │   ├── ViewToggle（网格/列表）
│   │   │   ├── FilterBar（C8，类型 + 收藏）
│   │   │   └── SortSelector（C8，排序）
│   │   ├── ScanProgressBanner（扫描中/扫描错误）
│   │   ├── AssetGrid / AssetList
│   │   │   └── AssetCard[]（1:1 卡片 / 列表行）
│   │   ├── EmptyState
│   │   ├── LoadingSkeleton
│   │   ├── ErrorState
│   │   └── Pagination（分页控件）
│   └── AssetLightbox（全屏遮罩，z-100）
│       ├── PreviewArea
│       │   ├── TopToolbar（关闭、标题、收藏、快捷键、操作按钮）
│       │   ├── MediaRenderer
│       │   ├── NavigationArrows
│       │   ├── Counter
│       │   └── ThumbnailStrip（底部缩略图导航）
│       └── MetadataSidebar（右侧 320px，z-110）
└── BatchToolbar（fixed bottom，选择模式时显示）
```

---

## 2. 组件职责边界

| 组件 | 职责 | 对应 Capability |
|------|------|----------------|
| `AssetTopBar` | 页面级标题、全局搜索、扫描/上传/设置入口 | C5/C8 |
| `AssetSidebar` | 左侧 Sidebar 容器，组合 MountTree/TypeFilter/TagCloud/ScanStatus | C1/C5/C8 |
| `MountTree` | 以紧凑列表/树形展示 storage_mounts，支持扫描/编辑/删除 | C1 |
| `TypeFilter` | 类型多选 checkbox | C8 |
| `TagCloud` | 标签占位组件（Phase 2） | — |
| `ScanStatus` | 展示上次扫描时间 / 当前扫描简要状态 | C2 |
| `AssetToolbar` | Gallery 内工具栏：视图切换 + 筛选 + 排序 | C5/C8 |
| `AssetGrid` | 响应式网格布局 | C5 |
| `AssetList` | 表格列表布局 | C5 |
| `AssetCard` | 单卡片渲染（1:1 grid / 列表行） | C5 |
| `ScanProgressBanner` | 全局扫描进度条 + 错误横幅 | C2 |
| `BatchToolbar` | 批量操作底部栏 | C10 |
| `AssetLightbox` | 全屏预览容器 | C6 |
| `MetadataSidebar` | 右侧元数据面板 | C6 |

---

## 3. 布局尺寸规范

| 元素 | 尺寸 | 备注 |
|------|------|------|
| TopBar | h-14 (56px), w-full | 固定顶部 |
| Sidebar | w-55 (220px), h-full | 固定左侧，独立滚动 |
| Gallery | flex-1, h-full | 独立滚动 |
| MetadataSidebar | w-80 (320px), h-full | Lightbox 时从右侧滑入 |
| BatchToolbar | h-16 (64px), fixed bottom | 选择模式时显示 |
| 卡片 grid gap | gap-4 (16px) | — |
| 卡片圆角 | rounded-lg | — |

---

## 4. 状态与布局映射

| 页面状态 | TopBar | Sidebar | Gallery | MetadataSidebar | BatchToolbar |
|----------|--------|---------|---------|-----------------|--------------|
| 默认有资产 | 显示 | 显示 | 网格/列表 | 隐藏 | 隐藏 |
| 加载中 | 显示（搜索禁用） | 骨架屏 | 骨架屏 | 隐藏 | 隐藏 |
| 空数据 | 显示 | 显示（可能空） | EmptyState | 隐藏 | 隐藏 |
| 错误 | 显示 | 显示 | ErrorState | 隐藏 | 隐藏 |
| 扫描中 | [停止] 按钮 | 灰化但可用 | 显示已有资产 + 进度条 | 隐藏 | 隐藏 |
| 批量选择 | [选择]/[取消] | 可用 | checkbox 卡片 | 隐藏 | 显示 |
| Lightbox 打开 | 隐藏/淡化 | 隐藏 | 遮罩覆盖 | 滑入 | 隐藏 |

---

## 5. 响应式行为

| 断点 | 布局变化 |
|------|---------|
| ≥ 1400px | 5 列网格，Sidebar 固定 |
| ≥ 1200px | 4 列网格，Sidebar 固定 |
| ≥ 960px | 3 列网格，Sidebar 固定 |
| ≥ 640px | 2 列网格，Sidebar 固定 |
| < 640px | 1 列网格，Sidebar 折叠为左侧滑出抽屉 |
| < 768px + Lightbox | MetadataSidebar 变为底部抽屉 |

---

## 6. 与当前实现的差异

| 当前实现 | 修订后布局 |
|---------|-----------|
| 单栏垂直：顶部 MountList 卡片 + Gallery | 三栏：Sidebar + Gallery + MetadataSidebar |
| MountList 作为独立大卡片 | MountTree 嵌入 Sidebar，紧凑展示 |
| 搜索/筛选/排序未接入 | TopBar 搜索 + Sidebar 类型筛选 + Gallery 工具栏排序 |
| `h-40` 非等比例卡片 | `aspect-square` 1:1 卡片 |
| `xl:6 lg:4 md:3 2` | `≥1400:5 / 1200:4 / 960:3 / 640:2 / <640:1` |
| Lightbox 无底部缩略图导航 | 增加 ThumbnailStrip |

---

*本原型作为 `gallery.md` 的补充，定义完整页面布局与组件边界。*
