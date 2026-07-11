# C5: Gallery + Browse

> **Capability**: 资产画廊浏览 — 网格/列表双视图、类型卡片、响应式布局
> **依赖**: C3/C4 (后端 API) + React 19 + Tailwind 4 + shadcn/ui
> **产出**: `src/pages/AssetsPage.tsx`（重写）+ `src/components/assets/`
> **原型**: `prototypes/gallery.md`

---

## BDD Scenarios

### Scenario 1: 默认网格视图浏览资产

```
Given 数据库中有 50 个资产（20 图片 + 15 视频 + 10 音频 + 5 文本）
When  用户导航到 AssetsPage
Then  页面以网格布局展示资产卡片（默认 4 列）
And   每张卡片显示：
     - 缩略图（图片/视频）或文件类型图标（音频/文本/3D）
     - 文件名（单行截断）
     - 文件类型 badge（image/video/audio...）
     - 收藏星标（如有）
And   支持响应式断点：≥1280px 6列 / ≥1024px 4列 / ≥768px 3列 / <768px 2列
```

### Scenario 2: 切换到列表视图

```
Given 用户在 Gallery 页面
When  点击视图切换按钮（列表图标）
Then  切换为表格列表视图：
     | 缩略图 | 文件名 | 类型 | 大小 | 修改日期 | 收藏 |
And   再次点击切换回网格视图
And   视图偏好记忆（刷新页面保持）
```

### Scenario 3: 空状态展示

```
Given 数据库中没有任何资产
When  用户导航到 AssetsPage
Then  显示空状态：
     - 大图标（FolderOpen）
     - 提示文字："还没有资产，请先添加存储目录并开始扫描"
     - CTA 按钮："添加资产目录"
```

### Scenario 4: 加载状态

```
Given 用户刚触发扫描，资产数据正在加载
When  AssetsPage 首次渲染
Then  显示骨架屏（skeleton grid）— 12 个占位卡片
And   数据加载完成后切换为实际内容
```

### Scenario 5: 错误状态

```
Given 后端 API 返回 500 错误
When  AssetsPage 尝试加载资产列表
Then  显示错误状态：
     - 错误图标 + "加载失败"
     - 错误详情（可展开）
     - "重试"按钮
```

---

## Invariants

### I1: 资产卡片统一结构

```typescript
interface AssetCard {
  asset: Asset;           // 完整资产数据
  viewMode: 'grid' | 'list';
  isSelected: boolean;    // 批量选择模式
  onSelect: () => void;
  onFavorite: () => void;
  onClick: () => void;    // 打开 Lightbox
}
```

### I2: 类型卡片渲染规则

| file_type | 预览区 | 信息 |
|-----------|--------|------|
| image | 缩略图（WebP） | 尺寸 |
| video | 首帧缩略图 + 播放图标覆盖 | 时长 |
| audio | 音频图标（Volume2） | 时长 |
| 3d_model | 3D 图标（Box） | 格式 |
| text | 文本图标（FileText） | 行数 |

### I3: 视图偏好持久化

通过 `system_settings` 表 key `ui.asset_view_mode` 持久化，默认 `grid`。

---

## E2E Scenarios

### E2E-1: 完整浏览流程

```
1. 打开 AssetsPage → 显示空状态
2. 添加挂载点 → 扫描 → 资产出现（加载状态 → 实际内容）
3. 点击视图切换 → 列表视图
4. 刷新页面 → 列表视图保持
5. 切换回网格视图
```

### E2E-2: 筛选交互

```
1. 资产列表含 image/video/audio
2. 点击类型筛选 "image" → 仅显示图片
3. 再点击 "video" → 显示图片+视频
4. 取消全部 → 显示全部
```

### E2E-3: 响应式测试

```
1. 窗口宽度 1400px → 6 列网格
2. 调整到 1100px → 4 列
3. 调整到 800px → 3 列
4. 调整到 500px → 2 列
```

---

## Component Tree

```
AssetsPage
├── AssetToolbar
│   ├── ViewToggle（grid/list）
│   ├── SearchBar（→ C8）
│   ├── FilterBar（type checkboxes + favorite toggle + sort）
│   └── BatchToolbar（→ C10，多选时显示）
├── AssetGrid / AssetList
│   └── AssetCard[]（虚拟滚动 >500 条）
├── EmptyState
├── LoadingSkeleton
└── ErrorState
```

---

## Out of Scope

- 文件夹树导航（Phase 2）
- 拖拽排序
- 资产分组（按日期/类型）
- 自定义列（列表视图固定列）

---

## UI/UX 修订附录（v2 — 2026-07-06）

> 依据参考原型 `AIGCMediaHubAlpah/docs/prototypes/asset-management/assets-main.md` 与当前实现差距分析修订。
> 完整差距分析见 `docs/specs/changes/02-asset-management/reports/ui-ux-gap-analysis.md`。

### 修订要点

1. **布局**: 从单栏垂直布局（顶部 MountList 卡片 + Gallery）改为三栏布局（Sidebar 220px + Gallery flex-1 + MetadataSidebar 320px）。
2. **MountList**: 从顶部大卡片改为左侧 Sidebar 内的紧凑 `MountTree` 组件。
3. **卡片**: 从 `h-40` 固定高度改为 `aspect-square` 1:1 比例；增加 hover overlay + 操作按钮组 + AIGC 徽标。
4. **响应式**: 断点从 `xl:6 lg:4 md:3 2` 调整为 `≥1400:5 / 1200:4 / 960:3 / 640:2 / <640:1`。
5. **状态覆盖**: 补充扫描进度横幅、扫描错误横幅、批量选择入口、Lightbox 底部缩略图导航。
6. **Out of Scope 保留**: 标签云、AI 打标、文件夹树完整导航仍排除，但在原型中保留占位结构。

### 新增 BDD Scenarios

#### Scenario 6: 三栏布局浏览

```
Given 数据库中有资产数据
When  用户导航到 AssetsPage
Then  页面展示三栏布局：左侧 Sidebar + 中间 Gallery + 隐藏的 MetadataSidebar
And   Sidebar 中包含文件夹树、类型筛选、扫描状态
And   Gallery 中包含工具栏、资产网格、分页控件
```

#### Scenario 7: 卡片 hover 操作

```
Given 用户在网格视图浏览资产
When  鼠标悬停在某个资产卡片上
Then  缩略图亮度降低并浮现 overlay
And   overlay 上显示收藏、详情、删除按钮
And   点击收藏按钮可切换收藏状态
```

#### Scenario 8: AIGC 徽标识别

```
Given 数据库中存在含 AIGC 元数据的资产
When  资产卡片渲染
Then  卡片右上角显示 "AI" 蓝色徽标
And   无 AIGC 元数据的资产不显示该徽标
```

#### Scenario 9: Lightbox 底部缩略图导航

```
Given 用户在 Lightbox 中查看资产
When  Lightbox 打开
Then  底部显示当前上下文资产的缩略图导航栏
And   当前资产高亮边框
And   点击其他缩略图可切换当前资产
```

#### Scenario 10: 扫描进度与错误反馈

```
Given 用户触发扫描
When  扫描进行中
Then  Gallery 顶部显示进度条、当前文件、统计信息
And   TopBar [扫描] 按钮变为 [停止] 按钮
When  扫描完成且存在错误
Then  显示黄色错误横幅，列出错误文件与重试入口
```

### 修改的 BDD Scenarios

#### Scenario 1 修订: 默认网格视图

```
Given 数据库中有 50 个资产（20 图片 + 15 视频 + 10 音频 + 5 文本）
When  用户导航到 AssetsPage
Then  页面以三栏布局展示
And   Gallery 以网格布局展示资产卡片（默认 5 列，≥1400px）
And   每张卡片显示：
     - 1:1 缩略图（图片/视频）或文件类型图标（音频/文本/3D）
     - 文件名（单行截断）
     - 文件类型 / 大小（可选）
     - 收藏星标（如有）
And   hover 时显示操作按钮组（收藏/详情/删除）
And   支持响应式断点：≥1400px 5列 / ≥1200px 4列 / ≥960px 3列 / ≥640px 2列 / <640px 1列
```

#### Scenario 4 修订: 加载状态

```
Given 用户刚触发扫描，资产数据正在加载
When  AssetsPage 首次渲染
Then  Sidebar 显示骨架屏占位
And   Gallery 显示 12 个 1:1 占位卡片骨架屏
And   数据加载完成后切换为实际内容
```

### 新增 Invariants

#### I4: 布局结构不可降级

```typescript
interface AssetsPageLayout {
  topBar: 'fixed h-14';
  sidebar: 'w-55 fixed left-0';
  gallery: 'flex-1';
  metadataSidebar: 'w-80 fixed right-0, only visible in Lightbox';
}
```

页面必须保持三栏信息架构，不得将 MountList 以独立大卡片形式置于 Gallery 上方。

#### I5: 卡片比例与 hover 操作

- 网格卡片预览区必须使用 `aspect-square` 保持 1:1 比例。
- 网格卡片必须实现 hover overlay，显示收藏、详情/打开、删除操作按钮。
- AIGC 资产卡片必须显示 "AI" 徽标。

#### I6: 响应式断点

| 视口宽度 | 列数 |
|----------|------|
| ≥ 1400px | 5 |
| ≥ 1200px | 4 |
| ≥ 960px | 3 |
| ≥ 640px | 2 |
| < 640px | 1 |

### 新增 E2E Scenarios

#### E2E-4: 三栏布局与 Sidebar 筛选

```
1. 打开 AssetsPage → 看到左侧 Sidebar + 中间 Gallery
2. 在 Sidebar 勾选 "image" 类型 → Gallery 仅显示图片
3. 取消勾选 → 恢复全部
4. 点击 Sidebar 中某个挂载点 → Gallery 按挂载点过滤
```

#### E2E-5: 卡片 hover 与快捷操作

```
1. 网格视图显示多个资产卡片
2. 鼠标悬停在卡片上 → 浮现操作按钮组
3. 点击收藏按钮 → 星标状态切换
4. 点击详情/打开按钮 → 打开 Lightbox
```

#### E2E-6: 响应式断点验证

```
1. 窗口宽度 1500px → Gallery 为 5 列
2. 调整到 1300px → 4 列
3. 调整到 1000px → 3 列
4. 调整到 700px → 2 列
5. 调整到 480px → 1 列，Sidebar 折叠
```

#### E2E-7: 扫描进度与错误反馈

```
1. 点击扫描按钮 → 顶部显示进度条
2. [扫描] 按钮变为 [停止] 按钮
3. 扫描完成后进度条 100% → 2s 后隐藏
4. 若存在错误文件 → 显示黄色错误横幅
5. 点击"重新扫描失败文件" → 仅重试错误文件
```

### Component Tree 修订

```
AssetsPage
├── AssetTopBar
│   ├── PageTitle
│   ├── SearchBar（C8）
│   └── GlobalActions（扫描/上传/设置）
├── AssetSidebar
│   ├── MountTree（C1，替代原顶部 MountList）
│   ├── TypeFilter（C8）
│   ├── TagCloud（占位，Phase 2）
│   └── ScanStatus
├── AssetGallery
│   ├── AssetToolbar
│   │   ├── ViewToggle
│   │   ├── FilterBar（C8）
│   │   └── SortSelector（C8）
│   ├── ScanProgressBanner
│   ├── AssetGrid / AssetList
│   │   └── AssetCard[]（1:1 grid / list row）
│   ├── EmptyState
│   ├── LoadingSkeleton
│   ├── ErrorState
│   └── Pagination
├── AssetLightbox
│   ├── PreviewArea
│   │   ├── TopToolbar
│   │   ├── MediaRenderer
│   │   ├── NavigationArrows
│   │   ├── Counter
│   │   └── LightboxThumbnailStrip
│   └── MetadataSidebar
└── BatchToolbar（fixed bottom）
```

### 新增前端实现清单

| 组件 | 优先级 | 说明 |
|------|--------|------|
| `AssetTopBar` | P0 | 顶部全局入口 |
| `AssetSidebar` | P0 | 左侧 Sidebar 容器 |
| `MountTree` | P0 | 紧凑挂载点树/列表 |
| `AssetCard` 重构 | P0 | 1:1 比例 + hover overlay + AIGC 徽标 |
| `AssetGrid` 断点调整 | P0 | 5/4/3/2/1 |
| `LightboxThumbnailStrip` | P1 | 底部缩略图导航 |
| `ScanProgressBanner` | P1 | 扫描进度 + 错误横幅 |
| `BatchToolbar` 入口 | P1 | 选择模式入口按钮 |

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| 响应式断点 | xs (<640px) / sm (≥640px) / md+ (≥960px) |
| 网格列数（v2 修订） | ≥1400px 5列 / ≥1200px 4列 / ≥960px 3列 / ≥640px 2列 / <640px 1列 |
| 卡片比例 | `aspect-square` 1:1，hover overlay 显示操作按钮组 |
| 工具栏行高 | ≤ 40px，紧凑模式字号 12-14px |
| 状态徽章 | `text-xs`，AIGC 徽标使用 `bg-blue-500/90` |
| 紧凑模式触发 | 视口宽度 < `md` (960px) |
| Sidebar 挂载点 | w-55 (220px)，紧凑模式自动折叠为图标条 |
| MetadataSidebar | w-80 (320px)，仅在 Lightbox 打开时显示 |

**关联 UI 规范文档**:
- 完整 UI 规范 → [prototypes/gallery.md](../../../prototypes/gallery.md)
- 旧版断点（≥1280/≥1024/≥768/<768）已被 v2 修订段取代，以 I6 为准

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 5 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 |
| 2026-07-06 | v2 修订附录 — 补充三栏布局 / 卡片比例 / 响应式断点（5/4/3/2/1） |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节，明确以 v2 修订段为准 |

