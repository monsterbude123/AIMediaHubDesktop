# Design: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **Capabilities**: C1–C4  
> **阶段**: design | **日期**: 2026-07-06  
> **状态**: 方案对比完成，推荐方案 A（内联迁移 — 最小侵入）  
> **输入**: proposal.md + spec.md + 5 contracts (domain-models/api/events/validation/patch) + ARCHITECTURE.md + adr.md  
> **产出**: design.md（本文件）+ tasks.md  
> **类型**: ADDITIVE 增量 — 对 02-asset-management C1 StorageMount 的补充  
> **父变更**: 02-asset-management（✅ APPROVED，4.71/5.0 A级）

---

## 1. 文档索引查询结果

> 按照 V7 Planner 要求，设计前执行 doc-map-manager 查询。索引路径：`docs/.docmap/docmap.db`（SQLite，`query-index.py` 查询），人类可读拆分版：`docs/CODEMAPS/*.md`：

| 查询主题 | 方式 | 结果 | 设计影响 |
|----------|------|------|----------|
| `is_default` 全文搜索 | search_content 全项目 | **0 命中**（仅本变更工件中有） | 全新字段，无冲突 |
| `DEFAULT_ASSETS_DIR` 搜索 | search_content 全项目 | **0 命中** | 全新配置项 |
| `StorageMount` 设计模式 | ARCHITECTURE.md §4.3, §5 | ✅ 注册表模式 + 策略模式 (Storage trait) + 观察者模式 (SSE) | 本变更不引入新模式 |
| `config 环境变量` | ADR-016 (figment) + config.rs | figment 四层合并：default → config.toml → `APP_` 前缀 env → CLI | `DEFAULT_ASSETS_DIR` 不使用 `APP_` 前缀，不参与 figment，**不与 ADR-016 冲突**（proposal D6 已决策） |
| `migration 设计模式` | 02-asset-management design.md §1.4 + 已有 011 文件 | 独立 migration 文件 (`NNN_name.sql`)，sqlx::migrate! 幂等 | 012 遵循同一模式 |
| `lib.rs 启动流程` | lib.rs 9 步流程 | migration → plugin scan → AppState → Router → bind → serve | `init_default_mount()` 插入步骤 4.5（migration 后、plugin scan 前） |
| 所有模块实施状态 | ARCHITECTURE.md §1.1 | 01-scaffold-foundation ✅ + 02-asset-management ✅ | 基线完备，仅增量 |
| prototypes/ 状态 | .state-card.md + list_dir | `00-appshell.md`, `07-error-fallback.md`, `07-toast-feedback.md` | OS2 跳过原型（badge + 按钮显隐粒度不满足触发条件） |
| test-plan/ 状态 | test-plan/README.md + quality-gating.md | 8 层金字塔 (G0-G7)，ADR-025 契约前置门禁 | contract test 骨架已在 api-contracts-patch.md 提供 |

> **结论**: 本次变更为全新能力（is_default 字段 + 启动自动挂载 + 删除保护），与已有文档、ADR 决策无冲突。基线代码（02-asset-management）完备，仅需增量修改。

---

## 2. 方案对比

### 2.1 方案 A：内联迁移 — 最小侵入（推荐）

**策略**: 在已有 `storage_mounts` 基础设施上做 ADDITIVE 增量，不创建新的 service 层或独立模块：

```
migration 012 (ALTER TABLE ADD COLUMN)
    ↓
Rust 模型增量 (Row/Detail + is_default: bool)
    ↓
lib.rs 启动钩子 (init_default_mount)
    ↓
API 保护 (delete_mount → 403)
    ↓
前端 UI 增量 (badge + 隐藏删除按钮)
```

**优势**:
- **零新模块**: 不需要创建 `services/default_mount.rs` 或新 API endpoint，`init_default_mount()` 作为 `lib.rs` 中的私有函数，约 30 行代码
- **变更面最小**: 仅 8 个文件（migration + 模型 + API handler + config + lib + 前端类型 + 2 个组件），与 proposal 变更矩阵完全一致
- **风险极低**: `ALTER TABLE ADD COLUMN` 零回滚风险（SQLite 兼容），所有 API 变更都是增量（加字段、加校验）
- **测试简单**: contract test 直接追加到已有 `storage_mount_api_contract_test.rs`，不需要新的 test harness
- **ADR-025 合规**: contract test 骨架已在 api-contracts-patch.md 提供（10 tests），可直接复用

**劣势**:
- `lib.rs` 会增加 ~30 行启动逻辑（但在 400 行限制内）
- `init_default_mount()` 与启动流程耦合（但这是故意的——它必须在 migration 后、server 启动前执行）

**时间**: 0.5-1 天（与 proposal 估时一致）

---

### 2.2 方案 B：独立 service 模块

**策略**: 创建 `services/default_mount.rs` 独立模块，通过 trait 抽象默认挂载逻辑：

```rust
// services/default_mount.rs
pub trait DefaultMountProvider {
    async fn init_default_mount(&self, pool: &SqlitePool) -> Result<(), AppError>;
}

pub struct EnvDefaultMountProvider { ... }
```

**优势**:
- 启动逻辑与 `lib.rs` 解耦
- 可单独单元测试（不需要启动整个 app）
- 未来可扩展多默认挂载点策略

**劣势**:
- **过度设计**: 当前需求仅单个 `DEFAULT_ASSETS_DIR`，trait 抽象无实际收益
- **变更面扩大**: 需要新文件 + services/mod.rs 注册 + lib.rs 注入，多 3 个文件
- **违反 YAGNI**: spec OS3 明确"不处理多默认挂载点"，OS4 明确"不处理 .env 热重载"
- **ADR-008 风险**: `lib.rs` 当前 ~135 行，加 30 行后 ~165 行，远低于 400 行上限；而新增 service 模块反而增加不必要的文件数

---

### 2.3 对比矩阵

| 维度 | 方案 A（内联迁移） | 方案 B（独立 service） |
|------|:-----------:|:-------------:|
| 变更文件数 | 8 | 11 |
| 新增文件数 | 1 (migration) | 2 (migration + service) |
| lib.rs 行数增量 | +30 (~165 行) | +5 (~140 行) |
| 单元可测试性 | 🟡 需集成测试 | 🟢 可独立单测 |
| 架构纯粹性 | 🟡 启动逻辑在 lib.rs | 🟢 service 层统一 |
| YAGNI 合规 | 🟢 仅实现需求 | 🔴 trait 抽象无实际收益 |
| 与 proposal 一致性 | 🟢 完全一致 | 🔴 超出变更矩阵 |
| 估时 | 0.5-1 天 | 1-1.5 天 |

---

### 2.4 推荐：方案 A（内联迁移 — 最小侵入）

理由：

1. **YAGNI 原则**: spec 明确 OS3（不处理多默认挂载点）+ OS4（不处理 .env 热重载）。独立 trait 抽象是面向"可能永远不需要"的需求做设计
2. **变更矩阵一致性**: proposal §变更矩阵 列出 8 个文件，方案 A 100% 匹配；方案 B 多出 3 个文件
3. **已有设计模式验证**: 
   - 02-asset-management 的 Storage trait（策略模式）用于多后端（local/sftp/s3/webdav）——这是真正的多态场景
   - 本变更的"默认挂载点"是**单一路径**，无多态需求，trait 模式不适用
4. **ADR-008 文件上限**: `lib.rs` 当前 135 行，加 30 行后 165 行，远低于 400 行限制。`api/storage_mounts.rs` 当前 616 行——但 delete_mount 仅加 ~10 行（is_default 检查），仍在 400 行内（如果触发上限，可在 implement 阶段拆分）
5. **测试策略**: `init_default_mount()` 的集成测试通过 contract test 覆盖（api-contracts-patch.md 已提供 4 个 init 相关 test 骨架），不需要独立单元测试——启动行为天然是集成场景

---

## 3. 技术方案详细设计

### 3.1 数据库变更：Migration 012

**文件**: `src-tauri/src/db/migrations/012_default_mount.sql`

```sql
-- Add is_default column to storage_mounts
ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
```

**设计决策**:
- **独立 migration，不修改 011**: sqlx::migrate! 按文件名前缀数字顺序执行。012 在 011 之后执行，零冲突
- **DEFAULT 0**: 所有已有挂载点自动获得 `is_default=0`，向后兼容
- **不添加 CHECK 约束**: SQLite INTEGER 列天然接受 0/1，应用层保证值域（validation-patch.md V-M10/V-MU5）
- **回滚风险**: 零。`ALTER TABLE ADD COLUMN` 在 SQLite 中是最安全的操作之一

---

### 3.2 Rust 模型增量

**文件**: `src-tauri/src/models/storage_mount.rs`

```rust
// [ADDITIVE] StorageMountRow — 追加 is_default 字段
pub struct StorageMountRow {
    // ... 已有 9 个字段不变 ...
    pub is_default: bool,  // [ADDITIVE]
}

// [ADDITIVE] StorageMountDetail — 追加 is_default 字段
pub struct StorageMountDetail {
    // ... 已有 8 个字段不变 ...
    pub is_default: bool,  // [ADDITIVE] 只读，API 不可修改
}

// From<StorageMountRow> for StorageMountDetail — 追加映射
impl From<StorageMountRow> for StorageMountDetail {
    fn from(row: StorageMountRow) -> Self {
        Self {
            // ... 已有映射不变 ...
            is_default: row.is_default,  // [ADDITIVE]
        }
    }
}
```

**设计决策**:
- `CreateMountRequest` / `UpdateMountRequest` **不变**: `is_default` 不接受/不修改（spec I1）
- 如果请求体包含 `is_default`，serde 自动忽略（Deserialize 不声明该字段）

---

### 3.3 配置增量

**文件**: `src-tauri/src/config.rs`

```rust
// [ADDITIVE] 在 AppConfig 中追加（不参与 figment 四层合并）
impl AppConfig {
    /// 读取 DEFAULT_ASSETS_DIR 环境变量（启动时一次性读取）
    pub fn default_assets_dir() -> Option<String> {
        std::env::var("DEFAULT_ASSETS_DIR")
            .ok()
            .filter(|s| !s.trim().is_empty())
    }
}
```

**设计决策** (proposal D6):
- 不使用 `APP_` 前缀（不参与 figment 合并）
- `std::env::var` 直接读取，返回 `Option<String>`
- 空字符串视为未设置（`filter`）
- 作为关联函数而非 `AppConfig` 字段，避免与 figment 序列化冲突

---

### 3.4 启动逻辑：init_default_mount()

**文件**: `src-tauri/src/lib.rs`

**插入位置**: 步骤 4（migration 完成）之后，步骤 5（plugin scan）之前

```rust
// 步骤 4.5: 初始化默认挂载点（migration 完成后，plugin scan 前）
init_default_mount(&pool).await;
```

**函数签名**:

```rust
/// 初始化默认挂载点
///
/// 读取 DEFAULT_ASSETS_DIR 环境变量，如果：
/// - 已设置且路径存在 → INSERT OR IGNORE（幂等）
/// - 已设置但路径不存在 → warn! 日志，跳过
/// - 未设置 → 跳过
///
/// 不返回错误，不阻止启动（spec Scenario 6）
async fn init_default_mount(pool: &SqlitePool) {
    let default_dir = match AppConfig::default_assets_dir() {
        Some(d) => d,
        None => return, // 未配置，跳过
    };

    let path = std::path::Path::new(&default_dir);
    if !path.exists() || !path.is_dir() {
        tracing::warn!("默认资产目录不存在: {}，跳过自动挂载", default_dir);
        return;
    }

    // 幂等创建：INSERT OR IGNORE 基于 base_path 唯一性
    // 注意：如果已有同 base_path 的记录（即使 is_default=0），不覆盖
    let mount_id = uuid::Uuid::new_v4().to_string();
    let result = sqlx::query(
        "INSERT OR IGNORE INTO storage_mounts \
         (id, name, mount_type, base_path, enabled, scan_interval, is_default) \
         VALUES (?, '默认资产目录', 'local', ?, 1, 0, 1)",
    )
    .bind(&mount_id)
    .bind(&default_dir)
    .execute(pool)
    .await;

    match result {
        Ok(r) if r.rows_affected() > 0 => {
            tracing::info!("默认挂载点已创建: {}", default_dir);
        }
        Ok(_) => {
            tracing::info!("默认挂载点已存在，跳过创建: {}", default_dir);
        }
        Err(e) => {
            tracing::error!("创建默认挂载点失败: {} — 应用继续启动", e);
        }
    }
}
```

**关键设计决策**:

| 决策 | 实现 | 对齐 spec |
|------|------|-----------|
| 幂等 | `INSERT OR IGNORE` — 基于 base_path（UNIQUE 约束需在 011 migration 中已存在。当前 011 未声明 UNIQUE，需在 012 中追加 `CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_mounts_base_path ON storage_mounts(base_path)`） | Scenario 2 |
| 路径不存在不阻止 | `warn!` + return（非 panic/Err） | Scenario 6 |
| DB 写入失败不阻止 | `error!` + return（不 panic） | V-IM5 |
| 默认名称 | `"默认资产目录"`（硬编码中文） | Scenario 1 |
| mount_type | 硬编码 `"local"` | spec OS8（仅 local） |
| enabled | 硬编码 `1` | Scenario 1 |

**⚠️ 重要发现 — base_path 唯一性约束缺失**: 当前 `011_storage_mounts.sql` 未声明 `UNIQUE(base_path)`。但 `api/storage_mounts.rs` 的 `create_mount` 中已有应用层重复检测（normalize_path 后比较）。`INSERT OR IGNORE` 需要数据库层 UNIQUE 约束才能生效。**建议在 012 migration 中追加唯一索引**：

```sql
-- 012 migration 追加：
ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_mounts_base_path ON storage_mounts(base_path);
```

> 替代方案：使用先 `SELECT` 后 `INSERT`（应用层去重）。但方案 A 偏好数据库层约束（一条 SQL 更简洁，且 UNIQUE 索引提升查询性能）。

---

### 3.5 API 保护：delete_mount 增量

**文件**: `src-tauri/src/api/storage_mounts.rs`

**变更点**: `delete_mount` handler 中，在"确认存在"查询中同时获取 `is_default`：

```rust
pub async fn delete_mount(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    // [MODIFIED] 查询时同时获取 is_default
    let existing: Option<(String, bool)> =
        sqlx::query_as("SELECT id, is_default FROM storage_mounts WHERE id = ?")
            .bind(&mount_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| AppError::Critical { ... })?;

    let (existing_id, is_default) = existing.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // [ADDITIVE] 默认挂载点保护
    if is_default {
        return Err(AppError::Error {
            code: 0,
            message: "默认挂载点不可删除".to_string(),
            status: StatusCode::FORBIDDEN,
        });
    }

    // ... 已有删除逻辑不变 ...
}
```

**设计决策**:
- **不引入新错误码**: 复用 `AppError::Error` + HTTP 403（spec OS7）
- **检查顺序**: is_default 先于 404（validation-patch.md V-MD5 — 合并为一条 SQL，同时获取 id 和 is_default）
- **不修改其他 handler**: list_mounts/create_mount/get_mount/update_mount 仅需在 SQL 中追加 `is_default` 列

**所有 API handler SQL 变更速查**:

| Handler | SQL 变更 | 说明 |
|---------|----------|------|
| `list_mounts` | SELECT 列追加 `is_default` | 返回列表中包含 is_default |
| `create_mount` | INSERT 列追加 `is_default` + VALUES 追加 `0` | 新创建的挂载点 is_default=0 |
| `get_mount` | SELECT 列追加 `is_default` | 返回详情中包含 is_default |
| `update_mount` | SELECT 列追加 `is_default`（两次查询） | 读取时不忽略该列 |
| `delete_mount` | SELECT 改为 `id, is_default` + 403 检查 | 核心变更 |
| `trigger_scan` | SELECT 列追加 `is_default` | sqlx::FromRow 需要列匹配 |
| `verify_mount` | SELECT 列追加 `is_default` | 同上 |

---

### 3.6 前端类型增量

**文件**: `src/shared/types/asset.ts`

```typescript
export interface StorageMountDetail {
  // ... 已有 8 个字段不变 ...
  is_default: boolean;   // [ADDITIVE] 只读
}
```

`CreateMountRequest` / `UpdateMountRequest` **不变**。

---

### 3.7 前端组件增量

#### MountCard.tsx

| 变更 | is_default=true | is_default=false |
|------|----------------|------------------|
| 默认 badge | 🏠 "默认" pill（蓝色/灰色） | 无 |
| 删除按钮 | **不渲染** | 正常渲染 |
| 其他按钮 | 正常渲染 | 正常渲染 |

```tsx
// [ADDITIVE] 在名称旁边加 badge
{mount.is_default && (
  <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
    默认
  </span>
)}

// [ADDITIVE] 条件渲染删除按钮
{!mount.is_default && (
  <button onClick={handleDelete} ...>
    <Trash2 className="w-4 h-4" />
  </button>
)}
```

#### MountList.tsx

无需结构性变更。`is_default` 由 MountCard 自行处理。

---

## 4. 文档影响清单

> **V7 要求**: 必须覆盖 modules/ + prototypes/ + test-plan/ + ARCHITECTURE.md。模块列表通过 CODEMAPS/*.md + SQLite 索引（`doc-map-manager` 技能）确认。

| # | 文档 | 影响 | 操作 | 优先级 |
|---|------|------|------|:------:|
| 1 | `ARCHITECTURE.md` §1.1 | 新增 03-default-asset-mount 模块行（后端+前端增量） | DOC SYNC #3 更新 | 🔴 必须 |
| 2 | `ARCHITECTURE.md` §4.3 | 资产管理行追加"含默认挂载点保护"备注 | DOC SYNC #3 更新 | 🟡 建议 |
| 3 | `modules/01-asset-management.md` | §6 API 设计 — DELETE endpoint 新增 403 场景；§10 前端组件表 MountCard/MountList 标注 is_default 改造 | DOC SYNC #3 更新 | 🔴 必须 |
| 4 | `prototypes/` | **无变更** — OS2 跳过原型阶段（badge + 按钮显隐不满足"新页面/新交互"触发条件） | N/A | — |
| 5 | `prototypes/00-appshell.md` | **无变更** — AppShell 布局不受影响 | N/A | — |
| 6 | `test-plan/README.md` | **无变更** — 测试金字塔结构不变，contract test 追加到已有文件 | N/A | — |
| 7 | `test-plan/quality-gating.md` | **无变更** — 门禁阈值不变 | N/A | — |
| 8 | `test-plan/pitfalls.md` | 可选新增：`INSERT OR IGNORE` 依赖 UNIQUE 约束的注意事项 | DOC SYNC #3 可选 | 🟢 可选 |
| 9 | `docs/contracts/schema.sql` | `storage_mounts` 表追加 `is_default` 列 | DOC SYNC #3 更新 | 🔴 必须 |
| 10 | `specs/.state-card.md` | 03 状态更新为 plan → implement | 下一阶段更新 | 🔴 必须 |
| 11 | `adr.md` | **无变更** — D6 决策已在 proposal.md 记录，ADR 层面无需新增 | N/A | — |
| 12 | `scaffold-roadmap.md` | **无变更** — 阶段 1a 已有 03-default-asset-mount 条目 | N/A | — |
| 13 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 自动重建（`build-index.py`） | DOC SYNC #3 自动 | 🔴 必须 |

**模块覆盖确认**（通过 CODEMAPS/*.md + `query-index.py --lookup` 验证）：

| modules/ 文件 | 本次变更影响 | 确认 |
|---------------|-------------|:--:|
| `00-plugin-system.md` | 无 | ✅ |
| `01-asset-management.md` | §6 DELETE 403 + §10 组件表 | 🔴 需更新 |
| `02-ai-services.md` | 无 | ✅ |
| `03-task-queue.md` | 无 | ✅ |
| `04-tag-system.md` | 无 | ✅ |
| `05-shared-module.md` | 无（types/asset.ts 自动同步） | ✅ |
| `06-aigc-capabilities.md` | 无 | ✅ |
| `07-comfyui-integration.md` | 无 | ✅ |

---

## 5. 关键决策记录

| # | 决策 | 理由 | 来源 |
|---|------|------|------|
| D1 | **is_default 是数据库字段** | 即使 .env 改了，历史挂载点状态不变 | proposal |
| D2 | **幂等创建: INSERT OR IGNORE** | 重复启动不重复插入 | proposal |
| D3 | **双重保护: 后端 403 + 前端隐藏按钮** | 防御深度 | proposal |
| D4 | **路径不存在不阻止启动** | `warn!` 日志，用户可后续修路径 | proposal |
| D5 | **默认挂载点允许编辑** | 仅禁止删除，保留操作灵活性 | proposal |
| D6 | **DEFAULT_ASSETS_DIR 不参与 figment** | `std::env::var` 直接读取 | proposal |
| D7 | **403 复用标准 HTTP 状态码** | 不引入新错误码 | spec OS7 |
| D8 | **方案 A: 内联迁移** | 最小侵入，YAGNI 合规 | 本 design §2.4 |
| D9 | **012 migration 追加 base_path UNIQUE 索引** | `INSERT OR IGNORE` 需要数据库层约束 | 本 design §3.4 发现 |

---

## 6. 技术风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|:----:|:----:|------|
| `INSERT OR IGNORE` 无 UNIQUE 约束失效 | 🟡 中 | 🔴 高（重复创建） | D9: 012 migration 追加 `CREATE UNIQUE INDEX IF NOT EXISTS` |
| `api/storage_mounts.rs` 超过 400 行 | 🟢 低 | 🟡 中 | 当前 616 行已超标（02 遗留），本次仅加 ~10 行；若 implement 阶段发现需拆分，建议拆出 `handlers/mount_crud.rs` + `handlers/mount_ops.rs` |
| `lib.rs` 超过 400 行 | 🟢 极低 | 🟢 低 | 当前 135 行，加 30 行后 165 行，远低于 400 上限 |
| 前端 `is_default` 字段未定义导致 tsc 错误 | 🟡 中 | 🟡 中 | TypeScript strict mode — 先改 `types/asset.ts` 再加组件逻辑 |
| SQLite `ALTER TABLE ADD COLUMN` 失败 | 🟢 极低 | 🟢 低 | SQLite 3.35+ 稳定支持，migration 框架自动回滚 |

---

## 7. 测试策略

| 层 | 测试 | 文件 | 来源 |
|----|------|------|------|
| G0 协议守卫 | schema.sql is_default 列存在 | `docs/contracts/schema.sql` | DOC SYNC #3 |
| G1 单元测试 | StorageMountRow/Detail FromRow + From 转换（含 is_default） | `models/storage_mount.rs` `#[cfg(test)]` | 模型增量 |
| G2 集成测试 | Migration 012 执行成功 + is_default DEFAULT 0 | `tests/` 新测试 | D9 |
| G5 契约测试 | 10 个 contract test 骨架（api-contracts-patch.md） | `tests/storage_mount_api_contract_test.rs` | 契约增量 |
| G3 前端组件 | MountCard: is_default=true → 无删除按钮 + 有 badge | `components/assets/__tests__/MountCard.test.tsx` | 前端增量 |
| G7 预检查 | cargo test + tsc + vitest | `scripts/pre-push.ps1` | ADR-024 |

**contract test 骨架映射** (api-contracts-patch.md → 实际实现):

| 契约 Test | 覆盖场景 | 实现标记 |
|-----------|----------|:------:|
| `delete_default_mount_returns_403` | DELETE is_default=1 → 403 | `#[ignore]` → 取消 |
| `delete_non_default_mount_returns_204` | DELETE is_default=0 → 204 | `#[ignore]` → 取消 |
| `list_mounts_includes_is_default_field` | GET list 含 is_default | `#[ignore]` → 取消 |
| `create_mount_always_returns_is_default_false` | POST → is_default=false | `#[ignore]` → 取消 |
| `create_mount_ignores_is_default_in_request` | POST 含 is_default:true → 忽略 | `#[ignore]` → 取消 |
| `update_mount_ignores_is_default_in_request` | PUT 含 is_default:false → 忽略 | `#[ignore]` → 取消 |
| `init_default_mount_creates_mount_when_path_exists` | 启动自动创建 | `#[ignore]` → 取消 |
| `init_default_mount_skips_when_path_not_exist` | 路径不存在跳过 | `#[ignore]` → 取消 |
| `init_default_mount_skips_when_env_not_set` | 未配置跳过 | `#[ignore]` → 取消 |
| `init_default_mount_is_idempotent` | 幂等 | `#[ignore]` → 取消 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始 design — 方案对比 (A vs B) + 技术方案详细设计 + 文档影响清单 + D9 发现 (base_path UNIQUE) |
