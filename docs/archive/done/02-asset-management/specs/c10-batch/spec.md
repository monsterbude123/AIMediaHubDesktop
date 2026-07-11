# C10: Batch Operations

> **Capability**: 多选模式 + 批量删除/打标
> **依赖**: C5 (Gallery 集成) + 后端批量 API
> **产出**: `MultiSelect` 逻辑 + `BatchToolbar` + `BatchDeleteDialog`

---

## BDD Scenarios

### Scenario 1: 进入多选模式

```
Given 用户在 Gallery 浏览资产
When  用户长按任意资产卡片（或点击工具栏「选择」按钮）
Then  进入多选模式：
     - 每个卡片左上角出现复选框
     - 顶部工具栏切换为 BatchToolbar（显示已选数量）
     - 点击卡片 → 切换该卡片选中状态（非打开 Lightbox）
And   已选数量实时更新：BatchToolbar 显示「已选 3 项」
```

### Scenario 2: Shift 范围选择

```
Given 多选模式中，已选中第 2 个资产
When  用户按住 Shift 并点击第 7 个资产
Then  第 2-7 个资产全部选中（范围选择）
And   已选数量 = 6
```

### Scenario 3: 批量删除

```
Given 多选模式中，已选中 5 个资产
When  用户点击 BatchToolbar 中的「删除」按钮
Then  弹出确认对话框：
     - 标题："确认删除"
     - 内容："确定要删除选中的 5 个资产吗？此操作不会删除源文件。"
     - 按钮："取消" / "确认删除"（destructive 红色）
When  用户点击「确认删除」
Then  发送 DELETE /api/v1/assets/batch { ids: [1,2,3,4,5] }
And   删除成功 → 退出多选模式 → Gallery 刷新
And   显示 toast "已删除 5 个资产"
```

### Scenario 4: 取消多选

```
Given 多选模式中
When  用户点击 BatchToolbar 中的「取消」按钮（或按 Esc）
Then  退出多选模式 → 恢复普通 Gallery 视图
And   所有选中状态清除
```

### Scenario 5: 批量操作错误处理

```
Given 选中的 5 个资产中，第 3 个已被其他操作删除
When  执行批量删除
Then  返回部分成功：
     { deleted: 4, failed: [{ id: 3, reason: "资产不存在" }] }
And  显示 toast "已删除 4 个资产，1 个失败"
And  列表刷新
```

---

## Invariants

### I1: 多选模式下的交互变更

| 操作 | 普通模式 | 多选模式 |
|------|---------|---------|
| 点击卡片 | 打开 Lightbox | 切换选中状态 |
| 点击星标 | 切换收藏 | 切换收藏（仍可用） |
| 长按卡片 | 进入多选 | — |

### I2: 批量删除不删源文件

资产删除仅删除数据库记录 + 缩略图文件，不删除原始文件。这是资产管理模块的核心设计原则。

### I3: 批量操作事务性

- 批量删除在单个事务内执行（全部成功或全部失败 vs 部分成功）
- Phase 1 采用「尽力而为」策略：逐个删除，收集失败项
- 原因：单个文件删除失败不应阻塞其他删除

---

## E2E Scenarios

### E2E-1: 完整批量删除流程

```
1. Gallery → 点击「选择」→ 进入多选模式
2. 逐个点击 3 张图片 → 已选 3 项
3. 点击删除 → 确认对话框
4. 确认 → 删除成功 → 退出多选
5. Gallery 刷新 → 3 张图片消失
```

### E2E-2: Shift 范围选择 + 取消

```
1. 进入多选 → 点击第 1 项
2. Shift + 点击第 10 项 → 1-10 全选
3. 点击第 5 项（取消选中）→ 1-4 + 6-10 选中
4. 按 Esc → 退出多选
```

### E2E-3: 空选择保护

```
1. 进入多选模式
2. 未选中任何资产
3. 批量删除按钮 → disabled（灰色不可点击）
4. 提示文字：「请先选择资产」
```

---

## Component Tree

```
BatchToolbar（多选模式时替代 AssetToolbar）
├── SelectedCount（「已选 N 项」）
├── SelectAllButton（全选当前页）
├── DeselectAllButton（取消全选）
├── Separator
├── BatchDeleteButton（红色，未选时 disabled）
├── BatchTagButton（灰色，预留接口 → Phase 2 对接 04-tag-system）
└── CancelButton（退出多选）
```

---

## API Contract

### DELETE /api/v1/assets/batch

```json
// Request
{ "ids": [1, 2, 3, 4, 5] }

// Response 200
{
  "code": 0,
  "data": {
    "deleted": 4,
    "failed": [
      { "id": 3, "reason": "资产不存在" }
    ]
  }
}
```

---

## Out of Scope

- 批量打标（标签系统 04-tag-system Phase 2）
- 批量移动/复制到目录
- 批量导出
- 批量修改元数据
- 撤销批量操作
- 跨页选择（全选所有页 → Phase 2）

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| BatchToolbar 位置 | 固定底部（`fixed bottom-0`），紧凑模式保留 |
| BatchToolbar 行高 | ≤ 40px，紧凑模式字号 12-14px |
| 已选数量徽章 | `text-xs`，紧凑模式字号保持 12-14px |
| 卡片复选框 | 卡片左上角，紧凑模式缩小至 16px |
| 批量删除按钮 | `variant="destructive"`，紧凑模式 `size="sm"` |
| 确认对话框 | 居中模态，紧凑模式字号 12-14px，宽度 `max-w-md` |
| Toast 提示 | 顶部，紧凑模式字号 12-14px，单行截断 |
| 长按进入多选 | 触发时长 500ms，紧凑模式保持 |

**关联 UI 规范文档**:
- BatchToolbar 规范 → [prototypes/gallery.md](../../../prototypes/gallery.md) §4
- 卡片多选状态 → [prototypes/gallery.md](../../../prototypes/gallery.md) §2.3

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 5 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
