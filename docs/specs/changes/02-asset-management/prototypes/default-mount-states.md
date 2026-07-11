# Prototype: DefaultMountStates — 默认挂载点状态全集（v4 重构，03 增量）

> **覆盖范围**: 03-default-asset-mount 全部 UI 表现（is_default 字段在 Sidebar 资源 Tab 的视觉/行为约束）
> **对应标准**: [standards/module-integration.md §2.4](../../../standards/module-integration.md) + 03 spec S1-S5
> **日期**: 2026-07-10 | **版本**: v4（DELTA ONLY + 路径修正）
> **前置阅读**: [UI-INTERACTION-TREE.md §A2.3 + 决策 Q4](./UI-INTERACTION-TREE.md)

---

## 1. 默认挂载点核心规则

> **决策 Q4**：列表最顶部 + ⭐ 默认徽标 + 删除按钮隐藏 + 编辑/扫描/验证按钮正常

**双重保护**：
- 前端：删除按钮永远不渲染（第一道防线）
- 后端：API 403 Forbidden（第二道防线）

**核心特性**：
- `is_default=true` 的挂载点始终位于列表最顶部
- 排序规则：`ORDER BY is_default DESC, created_at ASC`
- 最多只有一个 `is_default=true` 的挂载点（数据库 UNIQUE 约束）

---

## 2. 6 种挂载点状态

| # | 状态 | is_default | enabled | 扫描状态 | 颜色 |
|:-:|------|:----------:|:-------:|---------|------|
| D1 | 默认 · 已扫描 | ✅ | ✅ | 已完成 | 黄色徽标 |
| D2 | 默认 · 扫描中 | ✅ | ✅ | 进行中 | 黄色 + 蓝色进度 |
| D3 | 默认 · 已暂停 | ✅ | ❌ | 已停止 | 黄色 + 黄色文字 |
| D4 | 默认 · 扫描失败 | ✅ | ✅ | 错误 | 黄色 + 红色 |
| D5 | 默认 · 未扫描 | ✅ | ✅ | 未启动 | 黄色 + 灰色 |
| D6 | 非默认 · 已扫描 | ❌ | ✅ | 已完成 | 常规 |

---

## 3. D1 默认 · 已扫描（标准状态）

```
⭐ 默认资产目录          [默认]
   /tmp/assets
   1,247 项 · 已扫描
   [⏸] [🔄] [✏️]                  ← 无 🗑
```

**视觉规范**：
- ⭐ 图标：`text-yellow-400 fill-yellow-400`
- 「默认」徽标：`text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded`
- 卡片背景：`bg-card`（与其他挂载点一致）
- 边框：`border-transparent` → hover 时 `border-primary/50`

**操作按钮组**（无 🗑）：
- ⏸ 暂停：调用 `POST /mounts/{id}/disable`
- 🔄 重新扫描：调用 `POST /mounts/{id}/scan`
- ✏️ 编辑：打开编辑对话框

**为什么不能删除**：
- 默认挂载点是系统自动创建（来自 `.env` 的 `DEFAULT_ASSETS_DIR`）
- 删除会导致系统下次启动时再次创建，体验不一致
- 用户可通过「修改路径」调整默认挂载点的位置

---

## 4. D2 默认 · 扫描中

```
⭐ 默认资产目录          [默认]
   /tmp/assets
   1,247 项 · 扫描中 🔄 68%
   ████████░░░░ [⏹ 停止]            ← 单按钮替换多按钮
```

**视觉变化**：
- 状态行：「扫描中 🔄 68%」`text-primary`
- 操作按钮组替换为单个 [⏹ 停止]
- 进度条：`bg-primary h-1 rounded-full`

**操作**：
- ⏹ 停止：调用 `POST /mounts/{id}/scan/stop`
- ✏️ 编辑：灰化（disabled）
- ⭐ 徽标和位置保持

---

## 5. D3 默认 · 已暂停

```
⭐ 默认资产目录          [默认]
   /tmp/assets
   0 项 · 已暂停              ← 扫描数据被保留
   [▶ 恢复] [🔄] [✏️]              ← 无 🗑
```

**视觉变化**：
- 状态行：「已暂停」`text-yellow-400`
- 「▶ 恢复」按钮：调用 `POST /mounts/{id}/enable`
- 「🔄 重新扫描」：保留（即使暂停也能手动触发）

**为什么允许暂停默认挂载点**：
- 用户可能暂时不想扫描默认目录
- 暂停不影响其他挂载点
- 系统启动时若 `enabled=false`，不会触发自动扫描

---

## 6. D4 默认 · 扫描失败

```
⭐ 默认资产目录          [默认]
   /tmp/assets
   0 项 · 扫描失败 ⚠️
   [🔄 重试] [📋 查看错误] [✏️]   ← 无 🗑
```

**视觉变化**：
- 状态行：「扫描失败 ⚠️」`text-destructive`
- 卡片边框：`border-destructive/30`（红色警告）
- 「🔄 重试」按钮：`text-destructive`

**操作**：
- 🔄 重试：重新触发扫描
- 📋 查看错误：打开错误详情（ScanErrorDialog）
- ✏️ 编辑：可调整路径（解决路径不存在问题）

---

## 7. D5 默认 · 未扫描

```
⭐ 默认资产目录          [默认]
   /tmp/assets
   0 项 · 未扫描
   [▶ 开始扫描] [✏️]              ← 无 🗑
```

**视觉变化**：
- 状态行：「未扫描」`text-muted-foreground`
- 「▶ 开始扫描」按钮：触发首次扫描

**触发场景**：
- 系统刚启动，自动扫描未完成时
- 用户手动停止了之前的扫描

---

## 8. D6 非默认 · 已扫描（对比基准）

```
📁 Wallpapers
   D:\Wallpapers\
   987 项 · 已扫描
   [⏸] [🔄] [✏️] [🗑]            ← 含删除按钮
```

**与默认挂载点对比**：
- 无 ⭐ 图标
- 无「默认」徽标
- 包含 🗑 删除按钮
- 可通过右键菜单「设为默认」（Phase 2 占位）

---

## 9. 「设为默认」交互（Phase 2 占位）

> Phase 1 仅允许 1 个默认挂载点（系统创建）。Phase 2 允许多个挂载点之间切换默认。

### Phase 2 交互流程

```
非默认挂载点 → 右键 → 「⭐ 设为默认」
  │
  ├── 确认对话框：「将 Wallpapers 设为默认资产目录？当前默认资产目录将被取消默认标记。」
  │
  ├── 确认 → API: PUT /mounts/{id}/default
  │   └── 旧默认挂载点 is_default=false
  │   └── 新默认挂载点 is_default=true
  │   └── 列表顺序自动重排
  │
  └── 取消 → 无操作
```

### 当前 Phase 1 行为

右键菜单中「⭐ 设为默认」项：
- 显示但 disabled
- tooltip「默认挂载点切换将在 Phase 2 实现」
- 不影响任何操作

---

## 10. 多默认挂载点的边界处理

### 10.1 数据库层

```sql
-- 03 spec schema.sql
ALTER TABLE storage_mounts ADD COLUMN is_default BOOLEAN DEFAULT 0;
CREATE UNIQUE INDEX idx_storage_mounts_default
  ON storage_mounts(is_default) WHERE is_default = 1;
```

- 同一时间最多 1 个 `is_default=1`
- 数据库 UNIQUE 约束保证一致性

### 10.2 应用启动时

```typescript
// src-tauri/src/services/mount_init.rs
async fn ensure_default_mount(app_state: &AppState) -> Result<()> {
  let env_default = env::var("DEFAULT_ASSETS_DIR").ok();

  if let Some(path) = env_default {
    let existing = sqlx::query_as!(
      StorageMount,
      "SELECT * FROM storage_mounts WHERE is_default = 1"
    )
    .fetch_optional(&app_state.db)
    .await?;

    if existing.is_none() {
      sqlx::query!(
        "INSERT INTO storage_mounts (name, base_path, is_default, enabled) VALUES (?, ?, 1, 1)",
        "默认资产目录",
        path
      )
      .execute(&app_state.db)
      .await?;
    }
  }
  Ok(())
}
```

**幂等性**：
- 每次启动检查 `is_default=1` 的挂载点是否存在
- 存在 → 不创建
- 不存在 → 从 `.env` 读取并创建

---

## 11. 编辑默认挂载点对话框

> 与普通挂载点编辑相同，但 `name` 字段标为「系统保留」

```
┌─────────────────────────────────────────┐
│  编辑资产目录                     [✕]    │
├─────────────────────────────────────────┤
│                                         │
│  目录路径 *                              │
│  ┌─────────────────────────────────┐   │
│  │ /tmp/assets                [📂]  │   │
│  └─────────────────────────────────┘   │
│                                         │
│  名称（系统保留）                         │  ← 灰化
│  ┌─────────────────────────────────┐   │
│  │ 默认资产目录                      │   │  ← disabled
│  └─────────────────────────────────┘   │
│                                         │
│  启用                                   │
│  ☑ 启用此挂载点                         │
│                                         │
│  扫描间隔 (分钟)                         │
│  ┌──────┐                               │
│  │  0   │                               │
│  └──────┘                               │
│                                         │
│  ⭐ 此为默认资产目录，删除功能已禁用         │  ← 提示
│                                         │
│              [取消]    [保存]            │
└─────────────────────────────────────────┘
```

**特殊限制**：
- 名称字段 disabled（系统保留名称「默认资产目录」）
- 删除按钮在编辑对话框中也不显示
- 路径修改后需要重新扫描才能生效

---

## 12. 删除保护（双重防御）

### 前端（第一道）

```typescript
// src/components/sidebar/MountCard.tsx
const isDefault = mount.is_default;

return (
  <div>
    {/* ... */}
    {!isDefault && (
      <Button onClick={() => onDelete(mount.id)}>🗑</Button>
    )}
  </div>
);
```

### 后端（第二道）

```rust
// src-tauri/src/handlers/storage_mounts.rs
async fn delete_storage_mount(
  State(state): State<AppState>,
  Path(mount_id): Path<String>,
) -> Result<HttpResponse, ApiError> {
  let mount = sqlx::query_as!(StorageMount,
    "SELECT * FROM storage_mounts WHERE id = ?", mount_id
  )
  .fetch_one(&state.db)
  .await?;

  if mount.is_default {
    return Err(ApiError::Forbidden(
      "默认挂载点不可删除".to_string()
    ));
  }

  // ... 执行删除
}
```

### API 错误响应

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "默认挂载点不可删除",
    "details": {
      "mount_id": "default-uuid",
      "is_default": true
    }
  }
}
```

### 前端错误处理

```typescript
// src/services/api/storageMounts.ts
async function deleteMount(id: string) {
  try {
    return await api.delete(`/mounts/${id}`);
  } catch (err) {
    if (err.code === 'FORBIDDEN' && err.details?.is_default) {
      toast.error('无法删除默认挂载点');
      throw err;
    }
    throw err;
  }
}
```

---

## 13. 状态切换流程图

```
系统启动
  │
  ├── 检查 .env DEFAULT_ASSETS_DIR
  │   │
  │   ├── 未配置 → 不创建默认挂载点
  │   │
  │   └── 已配置 → 检查数据库
  │       │
  │       ├── 已存在默认挂载点 → 跳过
  │       │
  │       └── 不存在 → 创建并自动扫描
  │
  ↓
D5 未扫描 → D2 扫描中 → D1 已扫描
  │                    ↑
  └──── 用户点击[▶ 扫描] ┘

D1 已扫描 → D3 已暂停（用户点击 ⏸）
D3 已暂停 → D1 已扫描（用户点击 ▶ 恢复）
D1 已扫描 → D4 扫描失败（路径失效）
D4 扫描失败 → D2 扫描中（用户点击 🔄 重试）
```

---

## 14. 状态变化 / 移交清单 / 关联 Spec
→ 通用 11 状态表（默认挂载点 = Sidebar 资源 Tab 6 种状态）见 [_shared/state-table-template.md §2](./_shared/state-table-template.md)
→ 通用 8 项待定见 [_shared/handoff-checklist.md §1-2](./_shared/handoff-checklist.md)
→ z-index 层级见 [_shared/z-index-layers.md §1](./_shared/z-index-layers.md)
→ 通用 Spec 链接（C1/C2 + 03）见 [_shared/related-specs.md §2-3](./_shared/related-specs.md)
→ Workbench 完整框图见 [_shared/workbench-frame.md §2](./_shared/workbench-frame.md)
→ 本文件特有待定：⭐ 图标位置 / 「默认」徽标颜色 / 路径修改后行为 / 多默认挂载点切换（Phase 2）

## 15. Out of Scope

- 默认挂载点切换 UI → Phase 2
- 默认挂载点历史 → Phase 2
- 多个默认挂载点（数据库 UNIQUE 约束阻止）→ N/A

---

## 16. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | **v4 新增**：6 种状态完整分类（默认×5 + 非默认×1）+ 双重保护（前端 + 后端 403）+ 启动幂等性 + 编辑对话框 + Phase 2 设为默认占位 + 状态切换流程图 + 与 03 spec S1-S5 映射 |
| 2026-07-10 | v4 重构（DELTA ONLY + 路径修正到 `standards/module-integration.md`）— 引用 5 个 `_shared/` 公共文件，原 §14 关联 Spec + §15 移交清单合并为 1 行引用 |
