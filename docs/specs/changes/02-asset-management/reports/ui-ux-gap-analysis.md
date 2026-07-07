# UI/UX 差距分析报告 — 02-asset-management（C5 Gallery + C8 Search & Filter）

> **评估日期**: 2026-07-06
> **评估范围**: `AssetsPage` 当前实现 vs 参考原型 `AIGCMediaHubAlpah/docs/prototypes/asset-management/assets-main.md`
> **评估维度**: 布局结构、信息密度、搜索/筛选/排序、卡片设计、响应式、状态覆盖、Lightbox/MetadataSidebar
> **评估方法**: ui-ux-pro-max 设计审计 + prototype-design 原型规范对照

---

## 1. 执行摘要

当前 `AssetsPage` 在功能闭环（S1→S6）上已基本打通，但**视觉布局与参考原型存在显著差距**，直接表现为用户反馈的"拥挤"。核心问题集中在：

1. **缺少左侧 Sidebar**：参考原型的三栏布局被压缩为单栏垂直堆叠，导致目录管理、筛选、搜索全部挤在顶部或缺失。
2. **MountList 占用过多纵向空间**：存储目录以独立大卡片形式置于 Gallery 上方，严重挤压资产展示区域。
3. **搜索/筛选/排序组件未接入**：`SearchBar`/`FilterBar`/`SortSelector` 已存在，但 `AssetToolbar` 的 slot 未传入，导致 C8 能力不可见。
4. **卡片比例与信息密度过高**：当前 `h-40` 非等比例卡片 + 信息行，比参考原型的 1:1 卡片 + hover overlay 更拥挤。
5. **响应式断点过于密集**：当前 `xl:6 lg:4 md:3 2` 与参考原型 `≥1400:5 / 1200:4 / 960:3 / 640:2 / <480:1` 不一致，导致大屏显示过密。

**总体判定**: 当前实现属于"功能可用但体验降级"，需在不改变源码的前提下，先通过 spec 与原型修订对齐设计意图，再进入实现阶段。

---

## 2. 逐项差距对照

### 2.1 布局结构

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| 三栏布局：220px Sidebar（左）+ flex Gallery（中）+ 320px MetadataSidebar（右，仅 Lightbox） | 单栏垂直：顶部 MountList 卡片 + 下方 Gallery；无 Sidebar | 缺少左侧 Sidebar，导航/筛选/目录管理全部堆叠在顶部 | **P0** |
| TopBar 仅含标题、搜索、上传/扫描/设置 | TopBar 缺失；搜索/扫描/设置未集成 | 页面缺少全局操作入口 | **P0** |
| MetadataSidebar 在 Lightbox 时从右侧滑入 | Lightbox 全屏 + 右侧 MetadataSidebar，基本一致 | 符合参考，但缺少底部缩略图导航栏 | P2 |

**体验降级点**: 三栏布局是参考原型的核心信息架构，缺失后页面从"专业资产管理器"降级为"简单列表页"。

### 2.2 信息密度（MountList / 存储目录管理）

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| 存储目录以"文件夹树"形式嵌入左侧 Sidebar，每行仅 32px 高 | MountList 作为独立大卡片置于 Gallery 上方，含 header、卡片网格、空状态 | 占用大量纵向空间，挤压 Gallery 可视区域 | **P0** |
| 目录操作（扫描/验证/编辑/删除）以图标按钮 inline 展示 | MountCard 以卡片形式展示，信息层级重 | 同样信息量占用 3-4 倍空间 | **P1** |
| 扫描状态区域在 Sidebar 底部紧凑展示 | 无扫描进度/状态展示区域 | 扫描进度缺少常驻入口 | **P1** |

**体验降级点**: 用户一屏内能看到的资产数量大幅减少，且"目录管理"与"资产浏览"两个功能区无明确分区。

### 2.3 搜索 / 筛选 / 排序 UI

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| 顶部全局搜索框 + 类型筛选 checkbox + 标签云 + 排序下拉 | `SearchBar`/`FilterBar`/`SortSelector` 组件已存在，但 `AssetToolbar` slot 为空 | C8 能力实现但未接入 UI，导致用户无法使用 | **P0** |
| 搜索框带图标、清除按钮、focus expand 动效 | `SearchBar` 组件基本符合 | 接入即可 | P2 |
| 类型筛选 checkbox 组含 7 种类型（图片/视频/音频/文本/字体/3D/Marker） | `FilterBar` 仅含 5 种（image/video/audio/3d_model/text） | 缺少字体、Marker 类型（但当前 schema 是否支持需确认） | P2 |
| 标签云按 AND 逻辑过滤 | 无标签云（属 06-tag-system） | 明确 Out of Scope，建议 Phase 2 对齐 | — |
| 排序选项：文件名/大小/修改时间/类型/收藏 | `SortSelector` 已支持 name/size/date/type | 接入即可 | P2 |
| 筛选状态 URL 同步 | Store 中未实现 URL 同步 | 刷新后筛选条件丢失 | **P1** |

**体验降级点**: C8 Search & Filter 是本次 change 的明确范围，当前实现让该能力"不可见"，属于核心功能交付缺失。

### 2.4 卡片设计

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| 网格卡片：1:1 固定宽高比 | 网格卡片：`h-40` 固定高度，非等比例 | 图片被裁剪不一致，视觉不整齐 | **P1** |
| hover 时缩略图降暗 + overlay + 操作按钮组（收藏/详情/删除）淡入 | hover 仅边框高亮 | 缺少快捷操作入口，操作路径长 | **P1** |
| 视频卡片：首帧缩略图 + 播放图标覆盖 | 已实现播放图标覆盖 | 符合 | — |
| 音频/3D/文本卡片：类型图标居中 + slate-600 bg | 类型图标居中，但背景为 slate-800 | 颜色与参考原型略有差异 | P2 |
| 文件名 + 类型 badge 在卡片底部 | 已实现，但类型 badge 用英文 label | 建议用中文/图标增强可读性 | P2 |
| AIGC 徽标（右上角 "AI" 蓝色徽标） | 无 AIGC 徽标 | 无法快速识别 AI 生成资产 | **P1** |

**体验降级点**: 卡片是用户最高频凝视的区域，比例不统一 + 缺少 hover 操作 + 缺少 AIGC 徽标，直接降低浏览效率。

### 2.5 响应式布局

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| ≥1400px: 5 列 | `xl:grid-cols-6` | 多一列，更拥挤 | **P1** |
| ≥1200px: 4 列 | `lg:grid-cols-4` | 符合 | — |
| ≥960px: 3 列 | `md:grid-cols-3` | 符合 | — |
| ≥640px: 2 列 | 默认 `grid-cols-2` | 符合 | — |
| <480px: 1 列 | 仍 2 列 | 移动端过窄 | **P1** |
| <768px: Sidebar 折叠为汉堡菜单滑出 | 无 Sidebar，无折叠逻辑 | 移动端布局需重新设计 | **P1** |

**体验降级点**: 大屏列数过多导致信息过载，移动端未做 1 列适配。

### 2.6 状态覆盖

| 状态 | 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|------|---------|---------|---------|---------|
| 默认（有资产） | 三栏完整 | 单栏 | 布局差距 | P0 |
| 加载中 | 骨架屏 12 张卡片 | `LoadingSkeleton` 已存在 | 基本符合，但需接入到新布局 | P2 |
| 空状态 | 空状态引导 + [扫描] [上传] 按钮 | `EmptyState` 仅 [添加资产目录] | 缺少"上传"入口（若上传属 scope） | P2 |
| 错误状态 | 错误图标 + 详情 + 重试 | `ErrorState` 已实现 | 符合 | — |
| 批量选择模式 | 卡片 checkbox + 底部操作栏 + 全选/取消全选 | `BatchToolbar` 已实现，但入口在哪？ | 缺少"进入选择模式"的入口按钮 | **P1** |
| 扫描进行中 | 顶部 [停止] 按钮 + 进度条 + 统计 | 扫描由 MountCard 触发，无全局进度 | 缺少全局扫描进度反馈 | **P1** |
| 扫描完成 | Gallery 自动刷新 + Toast | 刷新由 react-query 处理 | 基本符合 | — |
| 扫描错误 | 黄色横幅 + 错误文件列表 | 无错误横幅 | 需补全 | **P1** |

**体验降级点**: 批量选择、扫描进度、扫描错误等状态缺少可见入口或反馈，降低操作信心。

### 2.7 Lightbox 与 MetadataSidebar

| 参考原型 | 当前实现 | 差距说明 | 严重程度 |
|---------|---------|---------|---------|
| 全屏黑色遮罩 | `bg-black/90` fixed inset-0 | 基本符合 | — |
| 左侧预览区 + 右侧 MetadataSidebar | 已实现 | 符合 | — |
| 底部缩略图导航栏 | 无 | 缺少快速跳转能力 | **P1** |
| 操作按钮组：编辑/收藏/下载/删除 | 仅有关闭 + 收藏 + 返回 | 缺少下载、删除、编辑入口 | **P1** |
| MetadataSidebar 滑入动画 | 直接渲染，无滑入动画 | 动效降级 | P2 |
| AIGC 参数面板可折叠 | 需读取 `MetadataSidebar.tsx` | 待确认 | P2 |
| 复制参数按钮 | 需读取 `MetadataSidebar.tsx` | 待确认 | P2 |

**体验降级点**: Lightbox 缺少底部缩略图导航和完整操作按钮组，降低预览效率。

---

## 3. 导致"体验降级"的关键项

以下差距若不排除，将构成明确的体验降级（相对于参考原型）：

| # | 降级项 | 影响 | 优先级 |
|---|-------|------|--------|
| 1 | 缺少左侧 Sidebar，三栏布局退化为单栏 | 信息架构混乱、操作入口缺失 | P0 |
| 2 | MountList 作为顶部大卡片占用过多空间 | 一屏资产数减少 40-50% | P0 |
| 3 | 搜索/筛选/排序组件未接入 | C8 功能不可见 | P0 |
| 4 | 卡片非 1:1 比例、无 hover 操作按钮、无 AIGC 徽标 | 浏览效率低、操作路径长 | P1 |
| 5 | 响应式断点不匹配，大屏过密、移动端未 1 列 | 多设备体验差 | P1 |
| 6 | 批量选择、扫描进度、扫描错误状态缺失 | 操作反馈不完整 | P1 |
| 7 | Lightbox 缺少底部缩略图导航和完整操作按钮 | 预览体验降级 | P1 |

---

## 4. 与 Out of Scope 的边界说明

参考原型中以下功能在当前 change 的 `Out of Scope` 中已明确排除，本次评估不视为差距：

- 标签云 / AI 自动打标 → 属 `06-tag-system` / `04-ai-services`
- 文件夹树导航 → 属 Phase 2
- 图片编辑（Canvas 裁剪/旋转/调节）→ 属 Phase 3
- 音频波形图 / 3D 缩略图 → 属 Phase 3
- SFTP/S3 挂载 → 属 Phase 2

**建议**: 在修订后的原型中保留这些区域的"占位结构"（如 Sidebar 中的"标签云"区域以灰色提示"Phase 2"），避免布局塌陷，同时明确标注为"建议 Phase 2 对齐"。

---

## 5. 评估结论

- **当前实现功能闭环已打通**，但 UI/UX 与参考原型差距显著，用户感知的"拥挤"主要源于：
  1. 缺少 Sidebar 导致信息堆叠；
  2. MountList 纵向占用过大；
  3. 搜索/筛选/排序未接入；
  4. 卡片与响应式密度过高。
- **建议立即启动 spec 修订**：将参考原型的三栏布局、Sidebar 内的文件夹树/筛选/搜索、卡片 1:1 比例、响应式断点等设计 intent 写入 C5/C8 spec 与原型。
- **建议实现阶段优先级**：P0 必须改（布局 + 接入搜索筛选排序），P1 强烈建议改（卡片、响应式、状态覆盖），P2 可后续迭代（动效、微调）。

---

## 6. 关联产出

- 修订后原型: `docs/specs/changes/02-asset-management/prototypes/gallery.md`
- 完整页面布局原型: `docs/specs/changes/02-asset-management/prototypes/assets-page.md`
- Spec 修订附录: `docs/specs/changes/02-asset-management/specs/c5-gallery/spec.md`
- Spec 修订附录: `docs/specs/changes/02-asset-management/specs/c8-search-filter/spec.md`
- 实现清单: 见本报告第 7 节

---

## 7. 前端实现清单（供 downstream implementer 参考）

### P0 — 必须修改

| 组件 | 修改内容 | 备注 |
|------|---------|------|
| `AssetsPage.tsx` | 重构为三栏布局；将 MountList 移入左侧 Sidebar；接入 SearchBar/FilterBar/SortSelector | 结构性改动 |
| `AssetToolbar.tsx` | 确保 slots 被正确传入并渲染；或改为直接组合子组件 | 当前 slots 为空是主要问题 |
| `AssetGrid.tsx` | 调整响应式断点为 5/4/3/2/1；卡片容器改为 1:1 比例 | 与原型对齐 |
| `AssetCard.tsx`（grid） | 改为 aspect-square 预览区；增加 hover overlay + 操作按钮组；增加 AIGC 徽标 | 视觉核心 |
| `MountList.tsx` / `MountCard.tsx` | 调整为 Sidebar 内紧凑列表/树形展示，非卡片网格 | 降低信息密度 |

### P1 — 强烈建议修改

| 组件 | 修改内容 | 备注 |
|------|---------|------|
| `AssetLightbox.tsx` | 增加底部缩略图导航栏；增加下载/删除/编辑操作按钮 | 预览体验 |
| `AssetsPage.tsx` | 增加全局扫描进度条/错误横幅；增加批量选择入口按钮 | 状态覆盖 |
| `assetStore.ts` | 增加 URL query params 同步（筛选状态持久化） | C8 Invariant |
| `AssetCard.tsx` | 批量选择模式下显示 checkbox + 选中序号 | 批量操作 |

### P2 — 可后续迭代

| 组件 | 修改内容 | 备注 |
|------|---------|------|
| `MetadataSidebar.tsx` | 增加滑入动画；AIGC 面板可折叠；复制参数反馈 | 动效/细节 |
| `EmptyState.tsx` | 增加"上传文件"按钮（若上传在 scope 内） | 空状态增强 |
| `FilterBar.tsx` | 扩展类型选项至 7 种（需后端支持） | 类型完整性 |

### 新增组件建议

| 组件名 | 用途 | 优先级 |
|-------|------|--------|
| `AssetSidebar.tsx` | 左侧 220px Sidebar：包含 MountList（文件夹树）、FilterBar、SortSelector、扫描状态 | P0 |
| `AssetTopBar.tsx` | 顶部标题 + 全局搜索 + 上传/扫描/设置按钮 | P0 |
| `AssetCardOverlay.tsx` | 卡片 hover 时的操作按钮组（收藏/详情/删除） | P1 |
| `LightboxThumbnailStrip.tsx` | Lightbox 底部缩略图导航 | P1 |
| `ScanProgressBanner.tsx` | 全局扫描进度条 + 统计 + 错误列表 | P1 |

### 可在现有组件上调整 vs 需要新建

- **可调整**: `AssetCard.tsx`（比例 + hover overlay）、`AssetGrid.tsx`（断点）、`AssetToolbar.tsx`（接入 slot）、`AssetsPage.tsx`（三栏布局重构）
- **建议新建**: `AssetSidebar.tsx`（职责清晰）、`AssetTopBar.tsx`（全局入口）、`LightboxThumbnailStrip.tsx`（独立职责）、`ScanProgressBanner.tsx`（全局状态）

---

*报告完成。下一步：产出修订后的原型与 spec 附录。*
