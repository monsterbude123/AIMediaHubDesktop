# C8: Search & Filter

> **Capability**: 关键词搜索 + 类型筛选 + 排序
> **依赖**: C5 (Gallery 集成) + 后端查询 API
> **产出**: `src/components/assets/SearchBar.tsx` + `FilterBar.tsx` + API 查询参数

---

## BDD Scenarios

### Scenario 1: 关键词搜索

```
Given 数据库中有资产：sunset.png（prompt: "beautiful sunset"）、mountain.jpg（prompt: "mountain view"）、audio.mp3
When  用户在搜索框输入 "sunset"
Then  资产列表过滤为仅 sunset.png（匹配 file_name 和 prompt 字段）
And  其他资产隐藏
And  清空搜索框 → 恢复全部资产
```

### Scenario 2: 类型筛选

```
Given 资产列表含 image(10) + video(5) + audio(3)
When  用户勾选类型筛选 "image"
Then  列表仅显示 10 张图片
When  再勾选 "video"
Then  列表显示 15 个（10 图片 + 5 视频）
When  取消全部勾选
Then  显示全部 18 个资产
```

### Scenario 3: 排序切换

```
Given 资产列表含不同日期/大小的文件
When  用户选择排序："日期（最新优先）"
Then  列表按 modified_time DESC 排列
When  切换为 "大小（最大优先）"
Then  列表按 file_size DESC 排列
When  切换为 "名称 A-Z"
Then  列表按 file_name ASC 排列
```

### Scenario 4: 组合筛选

```
Given 复杂筛选条件：类型=image + 搜索="sun" + 排序=最新 + 仅收藏
When  用户同时应用这些条件
Then  API 请求参数：
     ?file_type=image&search=sun&sort_by=modified_time&sort_order=desc&favorite_only=true
And   列表精确匹配所有条件
```

---

## Invariants

### I1: 搜索字段覆盖

| 搜索目标 | SQL 字段 |
|----------|----------|
| 文件名 | `assets.file_name LIKE '%keyword%'` |
| AIGC Prompt | `aigc_meta.prompt LIKE '%keyword%'`（LEFT JOIN） |
| 文件路径 | `assets.file_path LIKE '%keyword%'` |

使用 SQL `LIKE`（Phase 1），不引入 FTS5。

### I2: API 查询参数契约

```
GET /api/v1/assets
  ?page=1
  &page_size=50
  &file_type=image,video       -- 逗号分隔，空=全部
  &search=sunset               -- 关键词
  &favorite_only=true          -- 仅收藏
  &sort_by=name|date|size|type -- 排序字段
  &sort_order=asc|desc         -- 排序方向
  &mount_id=xxx                -- 按挂载点筛选
```

### I3: 筛选状态 URL 同步

筛选条件通过 URL query params 保持（`useSearchParams`），支持浏览器前进/后退和书签。

---

## E2E Scenarios

### E2E-1: 搜索流程

```
1. Gallery 显示 50 个资产
2. 输入 "sunset" → 列表缩小到 3 个
3. 清空搜索 → 恢复 50 个
4. 输入不存在的关键词 "xyz123" → 显示空结果："未找到匹配资产"
```

### E2E-2: 组合筛选 + 分页

```
1. 类型=image → 200 个结果
2. + 搜索="portrait" → 45 个结果
3. + 仅收藏 → 8 个结果
4. 切换排序 → 结果不变，顺序改变
```

### E2E-3: URL 持久化

```
1. 应用筛选条件（image + "sunset" + 按日期）
2. 刷新页面 → 筛选条件保持
3. 复制 URL 到新标签页 → 相同筛选结果
```

---

## Component Tree

```
FilterBar
├── SearchBar
│   ├── SearchInput（带搜索图标 + 清除按钮）
│   └── 防抖 300ms
├── TypeFilter
│   ├── Checkbox: image
│   ├── Checkbox: video
│   ├── Checkbox: audio
│   ├── Checkbox: 3d_model
│   └── Checkbox: text
├── FavoriteToggle（→ C9）
└── SortSelector
    ├── 名称 A-Z / Z-A
    ├── 日期（最新/最旧）
    ├── 大小（最大/最小）
    └── 类型
```

---

## Out of Scope

- 全文搜索引擎（FTS5 → Phase 2）
- 高级搜索语法（AND/OR/NOT）
- AIGC 参数搜索（按 seed/model/steps 搜索 → Phase 2）
- 搜索建议/自动补全
- 搜索结果高亮

---

## UI/UX 修订附录（v2 — 2026-07-06）

> 依据参考原型 `AIGCMediaHubAlpah/docs/prototypes/asset-management/assets-main.md` 与当前实现差距分析修订。
> 完整差距分析见 `docs/specs/changes/02-asset-management/reports/ui-ux-gap-analysis.md`。

### 修订要点

1. **搜索位置**: 搜索框从 Gallery 工具栏内移至 TopBar 全局搜索（与参考原型一致），同时在 Sidebar/工具栏保留快速过滤入口。
2. **筛选位置**: 类型筛选从 Gallery 工具栏内移至左侧 Sidebar；工具栏保留排序与视图切换。
3. **组件接入**: `SearchBar`/`FilterBar`/`SortSelector` 已存在但 `AssetToolbar` 的 slot 未传入，修订后要求强制接入。
4. **URL 同步**: 新增筛选状态 URL query params 同步，确保刷新/分享后筛选条件保持。
5. **移动端**: 筛选入口在 Sidebar 折叠时迁移至顶部抽屉/下拉。

### 新增 BDD Scenarios

#### Scenario 5: 搜索框位于 TopBar

```
Given 用户在 AssetsPage
Then  页面顶部 TopBar 右侧显示搜索框
When  用户在搜索框输入 "sunset"
Then  Gallery 实时过滤并显示匹配资产
And   URL 同步为 ?search=sunset
```

#### Scenario 6: 类型筛选位于 Sidebar

```
Given 用户在 AssetsPage
Then  左侧 Sidebar 显示类型筛选 checkbox 组
When  用户勾选 "image"
Then  Gallery 仅显示图片
And   URL 同步为 ?file_type=image
When  用户再勾选 "video"
Then  Gallery 显示图片 + 视频
And   URL 同步为 ?file_type=image,video
```

#### Scenario 7: 筛选状态 URL 同步

```
Given 用户已应用筛选：类型=image + 搜索="sunset" + 排序=date-desc + 仅收藏
When  用户刷新页面
Then  所有筛选条件从 URL 恢复
And   Gallery 结果与刷新前一致
When  用户复制 URL 到新标签页打开
Then  新标签页展示相同筛选结果
```

#### Scenario 8: 移动端筛选折叠

```
Given 用户视口宽度 < 640px
Then  Sidebar 折叠为汉堡菜单
When  用户点击筛选图标
Then  从顶部滑出筛选抽屉，包含类型筛选与排序
```

### 修改的 BDD Scenarios

#### Scenario 4 修订: 组合筛选

```
Given 复杂筛选条件：类型=image,video + 搜索="sun" + 排序=modified_time,desc + 仅收藏
When  用户同时应用这些条件
Then  API 请求参数：
     ?file_type=image,video&search=sun&sort_by=modified_time&sort_order=desc&favorite_only=true
And   URL 同步上述参数
And   列表精确匹配所有条件
```

### 新增 Invariants

#### I4: 搜索入口唯一性

- 全局搜索框必须位于 `AssetTopBar`。
- 搜索关键词通过 300ms 防抖触发 API 请求。
- 搜索框必须提供清除按钮（×），点击后立即清空搜索并恢复全部资产。

#### I5: 筛选组件位置

| 筛选维度 | 位置 | 组件 |
|----------|------|------|
| 关键词搜索 | TopBar | `SearchBar` |
| 文件类型 | Sidebar | `TypeFilter` |
| 仅收藏 | Sidebar / 工具栏 | `FavoriteToggle` |
| 排序 | Gallery 工具栏 | `SortSelector` |
| 挂载点 | Sidebar | `MountTree` |

#### I6: URL 同步契约

所有筛选状态必须同步到 URL query params：

```
?search={keyword}
&file_type={type1,type2}
&favorite_only=true
&sort_by=name|date|size|type
&sort_order=asc|desc
&mount_id={id}
```

页面加载时必须从 URL 初始化 `assetStore.filters`。

### 新增 E2E Scenarios

#### E2E-4: URL 筛选恢复

```
1. 应用筛选：类型=image + 搜索="mountain" + 排序=size-desc + 仅收藏
2. 浏览器刷新 → 所有条件保持
3. 修改 URL 中 search 为 "sunset" → Gallery 自动更新
4. 复制 URL 到新标签页 → 结果一致
```

#### E2E-5: Sidebar 与 TopBar 筛选联动

```
1. 在 TopBar 搜索 "cat" → Gallery 过滤
2. 在 Sidebar 勾选 "image" → 结果进一步缩小
3. 在工具栏切换排序为 "名称 A-Z" → 结果顺序改变
4. 清空搜索框 → 仅保留类型筛选
```

#### E2E-6: 空结果状态

```
1. 应用严格筛选：类型=image + 搜索="xyz123notfound"
2. Gallery 显示空结果提示："未找到匹配资产"
3. 提供 "清除筛选" 按钮，点击后恢复全部资产
```

### Component Tree 修订

```
FilterBar（在 Sidebar 内）
├── TypeFilter
│   ├── Checkbox: image
│   ├── Checkbox: video
│   ├── Checkbox: audio
│   ├── Checkbox: 3d_model
│   └── Checkbox: text
└── FavoriteToggle

AssetTopBar
└── SearchBar
    ├── SearchInput（带搜索图标 + 清除按钮）
    └── 防抖 300ms

AssetToolbar
├── ViewToggle
└── SortSelector
    ├── 名称 A-Z / Z-A
    ├── 日期（最新/最旧）
    ├── 大小（最大/最小）
    └── 类型
```

### 新增前端实现清单

| 组件/模块 | 优先级 | 说明 |
|-----------|--------|------|
| `AssetTopBar` | P0 | 包含全局 `SearchBar` |
| `AssetSidebar` 内 `TypeFilter` | P0 | 类型筛选从工具栏迁移到 Sidebar |
| URL 同步 hook (`useAssetUrlSync`) | P1 | 初始化/同步 `assetStore.filters` 与 URL |
| 移动端筛选抽屉 | P1 | Sidebar 折叠时的替代入口 |
| 空结果状态增强 | P2 | "未找到匹配资产" + "清除筛选" |

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| TopBar 搜索框 | 紧凑模式字号 12-14px，宽度 `w-64` (md) / `w-48` (sm) / `w-32` (xs) |
| 搜索防抖 | 300ms，紧凑模式保持 |
| 清除按钮 | 紧凑尺寸 `size="icon"`，仅在有输入时显示 |
| Sidebar 类型筛选 | checkbox 组，紧凑模式间距 `space-y-1`，字号 12-14px |
| 排序选择器 | 下拉，紧凑模式行高 ≤ 36px |
| 移动端筛选抽屉 | 顶部滑出，高度不超过 60vh，紧凑模式字号 12-14px |
| 空结果提示 | 居中，图标 `SearchX` + "未找到匹配资产" + 清除筛选按钮 |

**关联 UI 规范文档**:
- AssetTopBar 规范 → [prototypes/gallery.md](../../../prototypes/gallery.md) §3
- AssetSidebar 规范 → 见 C1 UI 规范
- 移动端筛选抽屉 → [10-app-shell/MobileShell](../../10-app-shell/)

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 4 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 |
| 2026-07-06 | v2 修订附录 — 搜索迁移至 TopBar + Sidebar 筛选 + URL 同步 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节，明确以 v2 修订段为准 |

