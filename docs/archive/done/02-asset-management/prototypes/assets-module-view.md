# Prototype: AssetsModuleView — 模块主视图（v4 重构）

> **嵌入位置**: WorkbenchArea
> **对应标准**: [standards/module-integration.md §2 A 级接入](../../../standards/module-integration.md)、§7 响应式 + 紧凑 UI
> **设计原则**: 一个 Tab 处理所有资产浏览功能
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY 重构 + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A4](./UI-INTERACTION-TREE.md)

---

## 1. 在 Workbench 内的位置
→ 完整 Workbench 框图见 [_shared/workbench-frame.md §2](./_shared/workbench-frame.md)
→ 本模块差异：WorkbenchArea 内部实现 AssetsModuleView（ModuleToolbar + Gallery）

## 2. AssetsModuleView 内部结构（本文件独有）

```
AssetsModuleView
├── ModuleToolbar (h-10, 40px, flex-shrink-0, border-b)
│   ├── SearchInput (w-64, placeholder "搜索资产...")
│   ├── TypeDropdown (图标按钮 + tooltip "类型筛选")
│   ├── SortDropdown (图标 + 当前排序)
│   ├── ViewToggle (⊞ 网格 / ▤ 列表)
│   ├── ScanButton / StopScanButton (动态)
│   ├── RefreshButton (⟳)
│   └── SelectionModeButton (☐ 进入批量选择)
└── GalleryArea (flex-1, overflow-y-auto)
    ├── ScanProgressBanner (扫描中显示)
    ├── AssetGrid (1:1 卡片) / AssetList (表格)
    │   └── AssetCard[] (aspect-square, hover overlay, AIGC 徽标)
    ├── EmptyState (3 种：未挂载/无匹配/首次访问)
    ├── LoadingSkeleton (10 张 1:1 骨架)
    ├── ErrorState (重试按钮)
    ├── LoadMoreTrigger (触底加载)
    ├── BatchToolbar (选择模式 fixed bottom)
    └── Lightbox (全屏遮罩, z-100)
```

## 3. 默认状态（Gallery 有资产 — 本文件独有）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 🔍[搜索资产...   ] [📷▼] [📅▼] [⊞▤] [📁 扫描] [🔄] [☐]                 │  ← ModuleToolbar h-10
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │⭐AIGC    │ │     ▶    │ │⭐AIGC    │ │          │ │          │  │  ← AIGC 徽标
│  │   🖼️    │ │   🎬     │ │   🖼️    │ │   🖼️    │ │   🖼️    │  │  ← 1:1 缩略图
│  ├──────────┤ ├──────────┤ ├──────────┤ ├──────────┤ ├──────────┤  │
│  │gen_01.png│ │scene.mp4 │ │gen_02.png│ │gen_03.jpg│ │gen_04.png│  │  ← text-sm truncate
│  │图片·2MB │ │视频·45MB │ │图片·1MB │ │图片·3MB │ │图片·2MB │  │  ← text-xs
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
│                        已加载 24 / 856 项                             │
└──────────────────────────────────────────────────────────────────────┘
```

### 3.1 卡片样式（1:1 + hover overlay + AIGC 徽标 — 本文件独有）

```
┌──────────────────┐
│ ⭐AIGC           │  ← 右上徽标，10px 字号，px-1.5 py-0.5
│                  │
│   [1:1 缩略图]    │  ← aspect-square, object-cover, bg-muted
│                  │
│  ┌──────────────┐│  ← hover overlay: bg-black/50 opacity-0→100
│  │★ ⓘ 🗑 📋      ││     200ms transition
│  └──────────────┘│
├──────────────────┤
│ ☆ 文件名.truncate │  ← text-foreground/80 text-sm
│ 图片 · 2.3 MB     │  ← text-muted-foreground text-xs
└──────────────────┘
```

### 3.2 卡片交互（本文件独有）

| 行为 | 触发 | 反馈 |
|------|------|------|
| 鼠标 hover | 卡片整体 | 边框 `border-primary/50` + 缩略图 `scale-[1.02]` 150ms |
| 鼠标 hover | 缩略图 | overlay 淡入（200ms）+ 操作按钮组显示 |
| 单击 | 卡片 | 打开 Lightbox（focus 在预览区） |
| 双击 | 卡片 | 打开 Lightbox（focus 在 MetadataSidebar） |
| 键盘 Enter | 卡片 focus 时 | 打开 Lightbox |
| 右键 | 卡片 | 弹出右键菜单（见 `context-menus.md`） |
| 长按 200ms | 卡片 | 进入批量选择模式（自动选中该卡） |

### 3.3 卡片样式令牌（本文件独有 — **不可丢失**）

| 元素 | Tailwind 令牌 |
|------|--------------|
| 卡片背景 | `bg-card` |
| 卡片边框 | `border border-border hover:border-primary/50` |
| 缩略图区 | `aspect-square overflow-hidden bg-muted` |
| 文件名 | `text-sm text-foreground/80 truncate` |
| 类型/大小 | `text-xs text-muted-foreground` |
| hover overlay | `bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200` |
| 操作按钮 | `text-white hover:text-primary` |
| 星标空心 | `text-muted-foreground hover:text-yellow-400` |
| 星标实心 | `text-yellow-400 fill-yellow-400` |
| AIGC 徽标 | `absolute top-2 right-2 px-1.5 py-0.5 text-[10px] bg-primary/20 text-primary rounded` |
| 卡片圆角 | `rounded-lg` |
| hover 缩放 | `group-hover:scale-[1.02] transition-transform duration-150` |
| 卡片内边距 | `p-2`（≤ 12px） |

### 3.4 响应式列数（v4 对齐 §7）

| 断点 | 列数 | 实现 |
|------|------|------|
| xs (< 640) | 2 | `grid-cols-2` |
| sm (640-1023) | 3 | `sm:grid-cols-3` |
| md (1024-1279) | 4 | `md:grid-cols-4` |
| lg (1280-1535) | 5 | `lg:grid-cols-5` |
| xl (≥ 1536) | 5 | `xl:grid-cols-5`（**v4 修正 v3 的 xl:6**，对齐 §7 紧凑） |

### 3.5 URL 同步（v4 强化 — 本文件独有）

8 个 query param：

| Param | 绑定 | 默认值 |
|-------|------|-------|
| `?search=xxx` | 搜索框值 | 空 |
| `?file_type=image,video` | 类型多选（逗号分隔） | 全部 |
| `?favorite_only=true` | 收藏过滤 | false |
| `?sort_by=name\|date\|size\|type` | 排序字段 | `date` |
| `?sort_order=asc\|desc` | 排序方向 | `desc` |
| `?mount_id=xxx` | 挂载点过滤 | 全部 |
| `?view=grid\|list` | 视图模式 | `grid` |
| `?select=true` | 批量选择模式 | false |

**实现**：加载从 URL 读取 → 初始化 `assetStore.filters`；变更 debounce 300ms 写回；`popstate` 触发重读。

## 4. 列表视图（本文件独有）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 🔍[搜索...]  [📷▼] [📅▼] [▤⊞]  [📁] [🔄] [☐]                          │
├──────────────────────────────────────────────────────────────────────┤
│ ☐ │ 缩略图 │ 文件名         │ 类型 │ 大小   │ 日期       │ 收藏 │AIGC│
├───┼────────┼────────────────┼──────┼────────┼────────────┼──────┼────┤
│ ☐ │ [40px] │ gen_001.png    │ 图片 │ 2.3MB  │ 07-06 18:32│  ☆  │ AI │  ← 40px 行高
└──────────────────────────────────────────────────────────────────────┘
```

- 列表行高 40px（满足 §7.2 紧凑条款）
- checkbox 默认隐藏，进入批量选择模式时显示
- 点击行任意位置 → 打开 Lightbox

## 5. 加载骨架屏（本文件独有）

```
┌──────────────────────────────────────────────────────────────────────┐
│ [███████████████]  [░░░] [░░░] [░░░] [░░░] [░░░] [░░░]              │  ← 工具栏骨架
├──────────────────────────────────────────────────────────────────────┤
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│ │░░░░░░░░░░│ │░░░░░░░░░░│ │░░░░░░░░░░│ │░░░░░░░░░░│ │░░░░░░░░░░│  │  ← 10 张 1:1 骨架
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. 空状态 / 错误状态

→ 9 种空状态完整分类见 [empty-states.md](./empty-states.md)（包括未挂载/无资产/搜索无匹配/类型/收藏/挂载/组合/Lightbox 404/扫描空）
→ 本文件视角仅展示 3 种主视图相关空态（未挂载/无资产/空匹配），其他见 [empty-states.md §2-4](./empty-states.md)

## 7. 错误状态（本文件独有）

```
┌──────────────────────────────────────────────────────────────────────┐
│                         ⚠️                                           │
│                      加载失败                                         │
│           无法连接到服务器，请检查后端是否已启动                          │
│                      [🔄 重试]   [📋 复制诊断信息]                      │
│           ▸ 错误详情: Connection refused                              │
└──────────────────────────────────────────────────────────────────────┘
```

## 8. 扫描中 / 批量选择 / Lightbox
→ 8 种扫描状态详细见 [scan-states.md](./scan-states.md)
→ 4 种批量状态详细见 [batch-states.md](./batch-states.md)
→ Lightbox 详细见 [lightbox.md](./lightbox.md)

## 9. 响应式断点
→ 完整契约见 [responsive-breakpoints.md](./responsive-breakpoints.md)（xs/sm/md+ 三档）
→ 本模块在 `useResponsive()` hook 下消费断点，禁止自行处理窗口大小变化。

## 10. 交互说明（本文件独有）

| 元素 | 行为 | 触发条件 | 关联 Spec |
|------|------|----------|----------|
| SearchInput | 300ms 防抖 → 触发 API | 任意输入 | C8 S1 / I3 |
| TypeDropdown | 多选下拉 | 点击 | C8 S2 |
| SortDropdown | 切换排序 | 点击 | C8 S3 |
| ViewToggle | 切换网格/列表 | 点击 | C5 S1 |
| ScanButton | 触发扫描 | 点击 | C2 |
| StopScanButton | 停止扫描 | 点击（扫描中） | C2 |
| RefreshButton | 重新拉取 | 点击 | — |
| SelectionModeButton | 进入批量选择 | 点击 | C10 |
| AssetCard | 打开 Lightbox | 单击/双击/Enter | C6 |
| AssetCard | 进入批量选择 | 长按 200ms | C10 |

## 11. 样式说明（本文件独有）

```
AssetsModuleView (flex-col, h-full)
├── ModuleToolbar (h-10, flex-shrink-0, border-b border-border, px-3)
│   └── 内部: flex items-center gap-1
└── GalleryArea (flex-1, overflow-y-auto, relative)
    └── 内部: p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 gap-4
```

## 12. 状态变化
→ 通用 11 状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)
→ 本文件特有状态（与主视图直接相关）：默认有资产 / 加载中 / 错误 / 扫描中 / 扫描错误 / 批量选择 / Lightbox

## 13. 移交清单
→ 通用 8 项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)
→ 本文件特有：卡片 hover 缩放比例 / 工具栏按钮间距 / 扫描进度条颜色 / AIGC 徽标配色 / 卡片圆角

## 14. 关联 Spec
→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)
→ 本文件特定链接：
- C5 Gallery + Browse
- C6 Lightbox + Detail
- C8 Search & Filter
- C9 Favorites
- C10 Batch Operations
- 接入标准 §2 A 级 / §7 响应式

## 15. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | 初始版本 v3 |
| 2026-07-10 | v4 修订（基于 UI-INTERACTION-TREE.md）：移除主区域顶部大卡片 / 卡片 1:1 + hover overlay + AIGC 徽标 / xl 5 列 / URL 同步 8 param |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件 |
