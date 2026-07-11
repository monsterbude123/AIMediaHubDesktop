# C9: Favorites

> **Capability**: 资产收藏标记（is_favorite 切换 + 收藏筛选）
> **依赖**: C5 (Gallery 集成) + `assets.is_favorite` 字段
> **产出**: `FavoriteButton` 组件 + API PATCH endpoint

---

## BDD Scenarios

### Scenario 1: 切换收藏状态

```
Given 资产卡片显示在 Gallery 中，当前 is_favorite=0
When  用户点击星标按钮（☆ 空心）
Then  PATCH /api/v1/assets/{id} { is_favorite: true }
And   星标变为实心（★）并高亮为黄色
And   再次点击 → PATCH { is_favorite: false } → 恢复空心
```

### Scenario 2: Lightbox 中切换收藏

```
Given Lightbox 打开，当前资产未收藏
When  用户按 F 键（或点击顶部星标）
Then  收藏状态切换
And   关闭 Lightbox 后 Gallery 中该卡片星标同步更新
```

### Scenario 3: 收藏筛选

```
Given 50 个资产中有 8 个已收藏
When  用户点击筛选栏的「仅收藏」开关
Then  列表仅显示 8 个已收藏资产
And   开关高亮为激活状态
And   再次点击 → 显示全部 50 个
```

### Scenario 4: 空收藏状态

```
Given 用户没有收藏任何资产
When  启用「仅收藏」筛选
Then  显示空状态：
     - 星标图标
     - "还没有收藏任何资产"
     - "浏览资产时点击星标即可收藏"
```

---

## Invariants

### I1: 乐观更新

收藏切换采用乐观更新策略：
1. 前端立即更新 UI（星标切换 + 本地状态）
2. 后台发送 PATCH 请求
3. 请求失败 → 回滚 UI + 显示 toast "操作失败，请重试"

### I2: 状态同步

- Gallery 卡片 + Lightbox + MetadataSidebar 三处星标状态必须同步
- 通过 Zustand `assetCache` store 统一管理
- 切换收藏时更新 cache 中的 `is_favorite` 字段

---

## E2E Scenarios

### E2E-1: 收藏完整流程

```
1. Gallery 浏览 → 点击星标收藏 asset #1
2. 切换到 Lightbox → 按 F 收藏 asset #2
3. 回到 Gallery → 启用仅收藏 → 显示 #1 和 #2
4. 取消 asset #1 收藏 → 列表仅剩 #2
5. 关闭仅收藏 → 全部显示，#1 星标为空
```

### E2E-2: 乐观更新失败回滚

```
1. 模拟网络错误
2. 点击星标收藏 → UI 立即变为实心
3. PATCH 请求失败 → UI 回滚为空心
4. Toast 提示 "收藏失败，请检查网络"
```

### E2E-3: 跨视图状态同步

```
1. Gallery 中收藏 asset #3 → 星标实心
2. 点击 #3 打开 Lightbox → 星标实心（一致）
3. Lightbox 中取消收藏 → 星标空心
4. 关闭 Lightbox → Gallery 中 #3 星标空心（一致）
```

---

## API Contract

### PATCH /api/v1/assets/:id

```json
// Request
{ "is_favorite": true }

// Response 200
{
  "code": 0,
  "data": {
    "id": 1,
    "is_favorite": true,
    ...
  }
}
```

---

## Out of Scope

- 收藏分组/收藏夹（Phase 2）
- 收藏排序（Phase 2）
- 收藏导出/分享
- 批量收藏/取消收藏（归入 C10 批量操作）

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| 星标按钮尺寸 | 卡片：`size="icon-sm"` (16px) / Lightbox：`size="icon"` (20px) |
| 星标颜色 | 未收藏：`text-muted-foreground`，已收藏：`text-yellow-500 fill-yellow-500` |
| Lightbox 星标位置 | 顶部工具栏右侧，紧凑模式保留 |
| 收藏筛选开关 | Sidebar 内 `FavoriteToggle`，紧凑模式字号 12-14px |
| Toast 提示 | 失败时顶部滑出，紧凑模式字号 12-14px，单行截断 |
| 空收藏状态 | 居中，星标图标 + 引导文案，紧凑模式图标尺寸缩小至 64px |

**关联 UI 规范文档**:
- AssetCard 星标规范 → [prototypes/gallery.md](../../../prototypes/gallery.md) §2.2
- Lightbox 工具栏 → 见 C6 UI 规范

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 4 个 BDD 场景 + 2 个 Invariants + 3 个 E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
