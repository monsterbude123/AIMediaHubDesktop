# 03-default-asset-mount — Proposal

> **阶段**: ⚡ Proposal | **日期**: 2026-07-06 | **框架**: fullstack4traev7 V7
> **类型**: ADDITIVE 增量 — 对 02-asset-management C1 StorageMount 的补充
> **父变更**: 02-asset-management（✅ APPROVED，4.71/5.0 A级）

---

## 背景

用户配置 `.env` 中的 `DEFAULT_ASSETS_DIR=/tmp/assets` 作为默认资产目录。应用启动时自动挂载，且**不可被移出/删除**。用户可另行添加其他资产目录。

当前 `storage_mounts` 表（011 migration）已支持 CRUD，但没有「默认挂载点」的概念 — 所有挂载点平等，均可被删除。

## 文档索引查询结果

| 查询 | 方式 | 结果 |
|------|------|------|
| `is_default` 全文搜索 | `search_content` 全项目 | **0 命中** → 全新能力 |
| `DEFAULT_ASSETS_DIR` | `search_content` 全项目 | **0 命中** → 全新配置项 |
| `默认.*挂载\|默认.*目录` | `search_content` 全项目 | `scan.default_mount_id`（不同概念）→ 无冲突 |
| `storage_mounts` / `StorageMount` | ARCHITECTURE.md §4.3 | ✅ 模型/API 均已实现 🟢 → 基线完备 |

> **结论**: 本次变更为全新能力（is_default 字段 + 启动自动挂载 + 删除保护），与已有文档无重叠，无冲突。

## 能力分解（Capabilities）

| # | Capability | 范围 | 依赖 |
|---|-----------|------|------|
| C1 | 数据库 is_default 字段 | migration 012 加列 + 模型映射 | DB: storage_mounts（011） |
| C2 | 默认挂载点启动创建 | lib.rs `init_default_mount()`，幂等 INSERT OR IGNORE | C1 + AppConfig |
| C3 | 删除保护（后端） | DELETE API 检查 is_default → 403 | C1 + api/storage_mounts.rs |
| C4 | 删除保护（前端） | MountCard 隐藏删除按钮 + MountList 显示"默认"badge | C1 + TS types |

## 非目标（Non-Goals）

> 以下为**可验证排除项**，reviewer 可逐条确认"不存在"。

| # | Non-Goal | 验证方式 |
|---|----------|---------|
| NG1 | **不创建新的 UI 页面或路由** — 仅改造已有组件 | 检查无新增 `.tsx` 路由文件 |
| NG2 | **不改变 Storage trait 或扫描逻辑** — 默认挂载点的扫描行为与普通挂载点一致 | diff 中无 `services/storage/` 或 `services/scanner/` 变更 |
| NG3 | **不限制用户添加其他挂载点** — 默认挂载点保护仅限自身 | 可通过 API 正常创建/删除非默认挂载点 |
| NG4 | **不处理 .env 热更新** — 仅启动时读取一次 | 无文件监听/重载逻辑 |
| NG5 | **不在前端添加"设为默认"按钮** — is_default 仅由后端在启动时设置，用户不可手动设置 | 无 `setDefault` mutation/handler |
| NG6 | **不创建多默认挂载点** — 设计上支持但非本次目标（`.env` 仅一个 `DEFAULT_ASSETS_DIR`） | 无批量默认创建逻辑 |
| NG7 | **不引入新的错误码** — 复用 403 标准 HTTP 状态码 | 无新增 `AppError` 变体 |

## 最小业务闭环（V7.1 — 不可降级）

```
S1: 配置 .env DEFAULT_ASSETS_DIR=/tmp/assets → 启动应用
S2: 打开存储挂载管理 → 看到默认挂载点已存在，带「默认」badge
S3: 默认挂载点无删除按钮 → 无法通过 UI 删除
S4: 通过 API 尝试 DELETE → 后端返回 403
S5: 用户可正常添加/编辑/扫描/验证非默认挂载点
```

## 变更矩阵

| 层 | 文件 | 动作 | 风险 |
|----|------|------|------|
| DB | `migrations/012_default_mount.sql` | 新增 — `ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0` | LOW |
| Rust | `models/storage_mount.rs` | 修改 — StorageMountRow + is_default: bool; StorageMountDetail + is_default: bool | LOW |
| Rust | `api/storage_mounts.rs` | 修改 — delete_mount: 查询 is_default，若为 1 → 403；list_mounts/create_mount SQL 加 is_default 列 | LOW |
| Rust | `config.rs` | 修改 — AppConfig 加 `default_assets_dir: Option<String>`，读取 `std::env::var("DEFAULT_ASSETS_DIR")` | LOW |
| Rust | `lib.rs` | 修改 — migration 后调用 `init_default_mount(pool, config)` | LOW |
| TS | `shared/types/asset.ts` | 修改 — StorageMountDetail 加 `is_default: boolean` | LOW |
| React | `components/assets/MountCard.tsx` | 修改 — is_default=true → 不渲染删除按钮 | LOW |
| React | `components/assets/MountList.tsx` | 修改 — is_default=true → 显示「默认」badge | LOW |

## 关键设计决策

| # | 决策 | 理由 |
|---|------|------|
| D1 | **is_default 是数据库字段**，非配置推导 | 即使 `.env` 改了，历史挂载点状态不变 |
| D2 | **幂等创建**：`INSERT OR IGNORE` 基于 base_path 去重 | 重复启动不重复插入 |
| D3 | **双重保护**：后端 API 403 + 前端 UI 隐藏删除按钮 | 防御深度 |
| D4 | **路径不存在不阻止启动**：仅 `warn!` 日志 | 用户可后续去 UI 修路径 |
| D5 | **默认挂载点允许编辑**（名称/路径/启用状态），仅禁止删除 | 保留操作灵活性 |
| D6 | `DEFAULT_ASSETS_DIR` 通过 `std::env::var` 直接读取 | 不具备 `APP_` 前缀，不参与 figment 四层合并 |

## 质量目标

- Migration 无回滚风险（仅 ALTER TABLE ADD COLUMN）
- 默认挂载点幂等创建（重复启动不重复插入）
- 后端 DELETE 保护：is_default=1 → 403
- 前端 DELETE 按钮：is_default=1 → 不渲染
- BDD scenarios ≥ 3, Invariants ≥ 2, E2E scenarios ≥ 3

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始 proposal — C1–C4 能力定义 + NG1–NG7 非目标 + D1–D6 设计决策 |
