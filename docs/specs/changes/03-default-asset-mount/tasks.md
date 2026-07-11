# Tasks: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **Capabilities**: C1–C4  
> **阶段**: plan | **日期**: 2026-07-06  
> **策略**: 方案 A（内联迁移 — 最小侵入），按 C1→C2→C3→C4 递进  
> **契约**: [domain-models-patch.md](contracts/domain-models-patch.md) · [api-contracts-patch.md](contracts/api-contracts-patch.md) · [events-patch.md](contracts/events-patch.md) · [validation-patch.md](contracts/validation-patch.md)  
> **原型**: 无（OS2 跳过原型阶段）  
> **总估时**: 0.5-1 天 | **依赖**: 02-asset-management ✅ (StorageMount CRUD + 前端组件就绪)

---

## 任务符号说明

| 符号 | 含义 | 说明 |
|:----:|------|------|
| 🔴 RED | Contract Test 骨架 | 先写失败测试，标记 `#[ignore]` 或 `test.skip()` |
| 🟢 GREEN | Production Code | 实现让测试通过的最小代码 |
| ♻️ REFACTOR | 优化/重构 | 不改行为，仅改善结构 |
| 🔗 | 依赖 | 引用 contracts/ 或 specs/ 中的定义 |

---

## 关键阻塞项

| 阻塞项 | 影响 Capability | 缓解 |
|--------|:------------:|------|
| **base_path UNIQUE 约束缺失** | C2 (init_default_mount 幂等) | D9: 012 migration 追加 `CREATE UNIQUE INDEX IF NOT EXISTS` |
| **api/storage_mounts.rs 已 616 行** | C3 (API 保护) | 本次仅加 ~10 行；如 implement 阶段超 400 行硬上限则拆文件 |

---

## 阶段 1: C1 — 数据库 is_default 字段（估时 20min）

> **目标**: migration 012 执行成功 + is_default 列存在 + DEFAULT 0  
> **验证**: `sqlx::migrate!` 无错误 + 已有测试全部通过  
> **依赖**: 无（02-asset-management 提供 DB）

### 1.1 Migration

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 1.1.1 | 创建 `src-tauri/src/db/migrations/012_default_mount.sql` — `ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0` + `CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_mounts_base_path ON storage_mounts(base_path)` | 🟢 GREEN | 10min | — | spec §数据库变更; domain-models-patch.md §4.1; design.md D9 |
| 1.1.2 | 运行 `cargo test` 确认所有已有测试通过（migration 012 被 sqlx::migrate! 自动执行） | 🟢 GREEN | 5min | 1.1.1 | — |
| 1.1.3 | 验证：`sqlite3` 检查 `PRAGMA table_info(storage_mounts)` 含 is_default 列 + `PRAGMA index_list(storage_mounts)` 含 idx_storage_mounts_base_path | 🟢 GREEN | 5min | 1.1.2 | validation-patch.md §12.1 |

**C1 完成标准**: ✅ migration 012 执行成功 + is_default 列存在 + UNIQUE 索引存在 + 已有测试全通过

---

## 阶段 2: C2 — 默认挂载点启动创建（估时 45min）

> **目标**: 应用启动时根据 `DEFAULT_ASSETS_DIR` 自动创建默认挂载点（幂等）  
> **验证**: contract test 通过 + 手动验证  
> **依赖**: C1 (migration)

### 2.1 配置增量

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.1.1 | 修改 `src-tauri/src/config.rs` — AppConfig 追加 `pub fn default_assets_dir() -> Option<String>` 关联函数（`std::env::var("DEFAULT_ASSETS_DIR").ok().filter(...)`） | 🟢 GREEN | 5min | — | domain-models-patch.md §新增概念; spec §配置约定 |
| 2.1.2 | `config.rs` 单元测试：`default_assets_dir()` 有值/空值/未设置三场景 | 🟢 GREEN | 10min | 2.1.1 | V-IM1 |

### 2.2 启动逻辑

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.2.1 | 修改 `src-tauri/src/lib.rs` — 新增 `async fn init_default_mount(pool: &SqlitePool)` 私有函数（含路径存在检查 + `INSERT OR IGNORE` + warn/info/error 日志） | 🟢 GREEN | 15min | 2.1.1, 1.1.1 | api-contracts-patch.md §新行为; spec Scenario 1/2/6 |
| 2.2.2 | 修改 `src-tauri/src/lib.rs` — 步骤 4 之后（migration 完成后，plugin scan 前）调用 `init_default_mount(&pool).await` | 🟢 GREEN | 5min | 2.2.1 | design.md §3.4 |
| 2.2.3 | `cargo build` 确认编译通过 | 🟢 GREEN | 5min | 2.2.2 | — |
| 2.2.4 | 🔴 将 `init_default_mount_*` 4 个 contract test 骨架追加到 `tests/storage_mount_api_contract_test.rs`（来自 api-contracts-patch.md），全部 `#[ignore]` | 🔴 RED | 5min | 2.2.2 | api-contracts-patch.md §Contract Test 骨架 |

**C2 完成标准**: ✅ `init_default_mount()` 编译通过 + 4 个 contract test 骨架就位

---

## 阶段 3: C3 — 删除保护（后端）（估时 1h）

> **目标**: DELETE API 检查 is_default → 403 + 所有 API handler SQL 追加 is_default 列  
> **验证**: 全部 10 个 contract test 通过 + curl 手动验证  
> **依赖**: C1 (migration) + C2 (模型)

### 3.1 模型增量

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.1.1 | 修改 `src-tauri/src/models/storage_mount.rs` — `StorageMountRow` 追加 `pub is_default: bool` 字段 | 🟢 GREEN | 3min | 1.1.1 | domain-models-patch.md §4.2 |
| 3.1.2 | 修改 `src-tauri/src/models/storage_mount.rs` — `StorageMountDetail` 追加 `pub is_default: bool` 字段 | 🟢 GREEN | 2min | 3.1.1 | domain-models-patch.md §4.2 |
| 3.1.3 | 修改 `From<StorageMountRow> for StorageMountDetail` — 映射 `is_default: row.is_default` | 🟢 GREEN | 2min | 3.1.2 | domain-models-patch.md §4.2 |
| 3.1.4 | 更新 `#[cfg(test)] mod tests` — `test_storage_mount_detail_from_row` 追加 `is_default` 字段断言 | 🟢 GREEN | 5min | 3.1.3 | domain-models-patch.md §4.2 |

### 3.2 API Handler 增量

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.2.1 | 修改 `api/storage_mounts.rs` — `list_mounts` SQL SELECT 追加 `is_default` 列 | 🟢 GREEN | 5min | 3.1.1 | api-contracts-patch.md §3.2 |
| 3.2.2 | 修改 `api/storage_mounts.rs` — `create_mount` INSERT 追加 `is_default` 列 + VALUES `0`；`StorageMountDetail` 构造追加 `is_default: false` | 🟢 GREEN | 5min | 3.1.2 | api-contracts-patch.md §3.1 |
| 3.2.3 | 修改 `api/storage_mounts.rs` — `get_mount` SQL SELECT 追加 `is_default` 列 | 🟢 GREEN | 3min | 3.1.1 | api-contracts-patch.md §3.3 |
| 3.2.4 | 修改 `api/storage_mounts.rs` — `update_mount` 两处 SELECT 追加 `is_default` 列（第 1 次确认存在 + 第 2 次查询更新后） | 🟢 GREEN | 5min | 3.1.1 | api-contracts-patch.md §3.4 |
| 3.2.5 | 修改 `api/storage_mounts.rs` — `delete_mount` SELECT 改为 `SELECT id, is_default` + 新增 is_default 检查（`if is_default → 403 "默认挂载点不可删除"`） | 🟢 GREEN | 10min | 3.1.1 | api-contracts-patch.md §3.5; validation-patch.md V-MD4/V-MD5 |
| 3.2.6 | 修改 `api/storage_mounts.rs` — `trigger_scan` SQL SELECT 追加 `is_default` 列 | 🟢 GREEN | 3min | 3.1.1 | — |
| 3.2.7 | 修改 `api/storage_mounts.rs` — `verify_mount` SQL SELECT 追加 `is_default` 列 | 🟢 GREEN | 3min | 3.1.1 | — |
| 3.2.8 | `cargo build` 确认编译通过（所有 SQL 列匹配） | 🟢 GREEN | 5min | 3.2.1–3.2.7 | — |

### 3.3 Contract Test 激活

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.3.1 | 🔴 将 api-contracts-patch.md 中的 6 个 CRUD contract test 骨架追加到 `tests/storage_mount_api_contract_test.rs`，全部 `#[ignore]` | 🔴 RED | 10min | 3.2.8 | api-contracts-patch.md §Contract Test 骨架 |
| 3.3.2 | 逐个取消 `#[ignore]`，验证全部 10 个 contract test 通过 | 🟢 GREEN | 15min | 3.3.1, 2.2.4 | api-contracts-patch.md |

**C3 完成标准**: ✅ 全部 10 个 contract test 通过 + curl DELETE 默认挂载点 → 403 + curl DELETE 普通挂载点 → 204

---

## 阶段 4: C4 — 删除保护（前端）（估时 30min）

> **目标**: MountCard 显示"默认"badge + 隐藏删除按钮；tsc 0 errors + vitest 通过  
> **验证**: 前端组件测试 + 手动 UI 验证  
> **依赖**: C3 (API 返回 is_default 字段)

### 4.1 类型增量

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.1.1 | 修改 `src/shared/types/asset.ts` — `StorageMountDetail` 追加 `is_default: boolean` | 🟢 GREEN | 2min | 3.2.1 | domain-models-patch.md §4.3 |
| 4.1.2 | `npx tsc --noEmit` 确认类型检查通过 | 🟢 GREEN | 3min | 4.1.1 | ADR-009 |

### 4.2 组件增量

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.2.1 | 修改 `src/components/assets/MountCard.tsx` — 名称旁追加 `{mount.is_default && <span>默认</span>}` badge | 🟢 GREEN | 5min | 4.1.1 | spec §组件行为规范; validation-patch.md V-FE2 |
| 4.2.2 | 修改 `src/components/assets/MountCard.tsx` — 删除按钮包裹 `{!mount.is_default && (...)}` 条件渲染 | 🟢 GREEN | 3min | 4.1.1 | spec §组件行为规范; validation-patch.md V-FE1 |
| 4.2.3 | 更新 `src/components/assets/__tests__/MountCard.test.tsx` — 新增 2 个测试：① is_default=true → 无删除按钮 + 有 badge；② is_default=false → 有删除按钮 + 无 badge | 🟢 GREEN | 10min | 4.2.2 | spec Scenario 4/5 |
| 4.2.4 | `npx vitest run` 确认组件测试通过 | 🟢 GREEN | 3min | 4.2.3 | ADR-009 |
| 4.2.5 | `MountList.tsx` — 无需修改（is_default 透传即可），确认 `npx tsc` 通过 | 🟢 GREEN | 2min | 4.1.1 | spec §组件行为规范 |

**C4 完成标准**: ✅ tsc 0 errors + vitest 组件测试通过 + UI 上默认挂载点显示 badge 且无删除按钮

---

## 阶段 5: 集成验证（估时 20min）

> **目标**: 全量回归 + E2E 场景验证  
> **依赖**: C1–C4 全部完成

### 5.1 全量测试

| # | Task | 标记 | 估时 | 依赖 |
|---|------|:----:|------|------|
| 5.1.1 | `cargo test` — 确认所有 Rust 测试通过（已有 + 新增 contract tests） | 🟢 GREEN | 5min | C3 |
| 5.1.2 | `npx tsc --noEmit && npx vitest run` — 确认前端类型检查 + 测试通过 | 🟢 GREEN | 5min | C4 |

### 5.2 E2E 手动验证

| # | Task | 标记 | 估时 | 依赖 | 对应 spec |
|---|------|:----:|------|------|----------|
| 5.2.1 | 配置 `.env: DEFAULT_ASSETS_DIR=/tmp/test-default` → 启动应用 → 验证默认挂载点自动创建 | 🟢 GREEN | 3min | 5.1.1 | E2E-1 步骤 1-3 |
| 5.2.2 | 重启应用 → 验证幂等（无重复创建） | 🟢 GREEN | 2min | 5.2.1 | E2E-1 步骤 7 |
| 5.2.3 | DELETE 默认挂载点 → 403；DELETE 普通挂载点 → 204 | 🟢 GREEN | 3min | 5.2.1 | E2E-1 步骤 6; E2E-2 |
| 5.2.4 | 前端 UI：默认挂载点显示 badge + 无删除按钮 | 🟢 GREEN | 2min | 5.2.1 | E2E-4 |

---

## 任务依赖图

```
C1 (migration)
│
├── C2 (启动创建)
│   ├── 2.1 配置增量
│   └── 2.2 启动逻辑 ──────┐
│                          │
├── C3 (API 保护)          │
│   ├── 3.1 模型增量       │
│   ├── 3.2 Handler 增量   │
│   └── 3.3 Contract Test ←┤ (依赖 C2 的 init test 骨架)
│                          │
└── C4 (前端 UI)           │
    ├── 4.1 类型增量       │
    └── 4.2 组件增量       │
        │                  │
        └──── 集成验证 ────┘
```

---

## 变更文件清单（与 proposal 对齐）

| # | 文件 | 动作 | Capability | 阶段 |
|---|------|------|:----------:|:----:|
| 1 | `src-tauri/src/db/migrations/012_default_mount.sql` | **新增** | C1 | 1 |
| 2 | `src-tauri/src/models/storage_mount.rs` | **修改** | C3 | 3.1 |
| 3 | `src-tauri/src/api/storage_mounts.rs` | **修改** | C3 | 3.2 |
| 4 | `src-tauri/src/config.rs` | **修改** | C2 | 2.1 |
| 5 | `src-tauri/src/lib.rs` | **修改** | C2 | 2.2 |
| 6 | `src/shared/types/asset.ts` | **修改** | C4 | 4.1 |
| 7 | `src/components/assets/MountCard.tsx` | **修改** | C4 | 4.2 |
| 8 | `src/components/assets/MountList.tsx` | **确认不变** | C4 | 4.2 |
| 9 | `src-tauri/tests/storage_mount_api_contract_test.rs` | **修改** | C2/C3 | 2.2/3.3 |
| 10 | `src/components/assets/__tests__/MountCard.test.tsx` | **修改** | C4 | 4.2 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始 tasks — 5 阶段 27 任务 + 10 contract test 映射 + 依赖图 |
