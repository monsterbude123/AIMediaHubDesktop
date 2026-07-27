# 00-04-system-settings — Acceptance Scorecard

> **审查日期**: 2026-07-24
> **审查 Agent**: reviewer (V9.3)
> **审查范围**: 5 维度全覆盖（后端 Rust + 前端 TS + API 契约 + 测试 + 安全）

---

## 门禁检查

| # | 门禁项 | 状态 | 证据 |
|---|--------|------|------|
| G1 | tasks.md 全 [x] | ✅ | 28/28 已勾选 |
| G2 | spec.md Closure Checklist 全 [x] | ❌ | 1-6, 8 仍标记 ⏳ |
| G3 | Rust tests 100% 通过 | ✅ | `cargo test --lib -- settings::` → 18/18 passed |
| G4 | 前端 tests 100% 通过 | ✅ | `vitest run` → 3 files / 40 tests passed |
| G5 | cargo clippy 0 settings 错误 | ✅ | cargo clippy 0 warnings in settings module |
| G6 | tsc --noEmit 0 本模块错误 | ❌ | `appConfigStore.ts:375` unused `results` |
| G7 | 硬编码端口/地址 | ❌ | `config.ts:9` `127.0.0.1:18080` |
| G8 | TODO/FIXME/HACK/placeholder | ✅ | 0 命中（Placeholder 均为 React HTML 属性） |

---

## 1. Spec 对齐 — 22 / 25

| REQ | 说明 | 状态 | 备注 |
|-----|------|------|------|
| REQ-1 | 4 KV CRUD 端点 | ✅ | GET/PUT/DELETE /bulk 全部实现，路径/方法/响应正确 |
| REQ-1 404 | GET 不存在返回 404 | ✅ | `error_response(404, "not_found", None)` |
| REQ-1 400 | PUT 非法 JSON 返回 400 | ✅ | `validate_config_value` → `invalid_json` |
| REQ-1 事务 | bulk 原子性 | ✅ | `BEGIN → validate all → upsert → COMMIT` |
| REQ-2 | agent LLM schema | ✅ | CONTAINER_SETTINGS 含 agent.default_model / system_prompt_suffix |
| REQ-3 | SystemSettingsPage 入口 | ✅ | CategoryNav（通用/Agent/显示）+ SettingsGroup |
| REQ-3 分组 | contribution 分组渲染 | ✅ | `groupedItems` 按 category 分组 |
| REQ-4 | useAppConfigStore API 持久化 | ✅ | loadConfigFromApi / setSetting → apiSetConfig |
| REQ-4 同步 | 跨标签页 storage event | ✅ | 4 边界处理全部实现 |
| REQ-4 残留 | localStorage 忽略 | ✅ | 初始化仅从 API 读取 |
| INV-SET-01 | JSON 校验 | ✅ | `serde_json::from_str` |
| INV-SET-02 | agent 重连生效 | ✅ | 架构解耦（独立表），agent 通过 REST 读取 |
| INV-SET-03 | bulk 原子事务 | ✅ | sqlx Transaction commit/rollback |
| INV-SET-04 | key UNIQUE + upsert | ✅ | `PRIMARY KEY` + `ON CONFLICT DO UPDATE` |
| Closure | Checklist 更新 | ❌ | spec.md Closure 仍显示 ⏳（-2） |
| Acceptance | 4 条验收 | ⚠️ | E2E 清单 4 项未单独验证（-1） |

---

## 2. 契约一致 — 22 / 25

### API Contracts (§1-§4)

| 端点 | 契约要求 | 实现 | 匹配 |
|------|---------|------|:----:|
| `GET /api/v1/config/{key}` | 200 `{key, value, updated_at}` / 404 `{error:"not_found"}` | routes.rs:48-64 | ✅ |
| `PUT /api/v1/config/{key}` | 200 `{key, value, updated_at}` / 400 `invalid_json` / 400 `invalid_key` | routes.rs:70-93 | ✅ |
| `DELETE /api/v1/config/{key}` | 200 `{deleted:true}`（幂等） | routes.rs:98-113 | ✅ |
| `POST /api/v1/config/bulk` | 200 `{written, updated_at}` / 400 `bulk_atomic_fail` + `item_index` | routes.rs:119-151 | ✅ |

### Domain Models

| 结构体 | 契约 | 实现（types.rs） | 匹配 |
|--------|------|-----------------|:----:|
| SystemSetting / ConfigItem | key(String) + value(String) + updated_at(String) | 完全匹配 + sqlx::FromRow | ✅ |
| SetConfigRequest | {value: String} | ✅ | ✅ |
| BulkConfigRequest | {items: Vec<BulkConfigItem>} | ✅ | ✅ |
| BulkConfigItem | {key: String, value: String} | ✅ | ✅ |
| DeleteResponse | {deleted: bool} | ✅ | ✅ |
| BulkResponse | {written: usize, updated_at: String} | ✅ | ✅ |

### Validation Rules

| 校验 | 契约要求 | 实现 | 偏差 |
|------|---------|------|------|
| key 格式 | `[a-z0-9._]+` | 更严格：必须小写字母开头 + 禁止尾随点 | ⚠️ 正向偏差（不破坏） |
| value JSON | `serde_json::from_str` | ✅ 完全一致 | ✅ |
| bulk 事务顺序 | BEGIN → validate → upsert → COMMIT | ✅ 完全一致 | ✅ |
| DELETE 幂等 | 200 `{deleted:true}` | ✅ 完全一致 | ✅ |

### Event Contracts

| 规则 | 契约 | 实现（appConfigStore.ts） | 匹配 |
|------|------|--------------------------|:----:|
| 边界1: key 匹配 | `event.key !== 'settings:broadcast'` 忽略 | ✅ 第708行 | ✅ |
| 边界2: null | `event.newValue === null` 忽略 | ✅ 第710行 | ✅ |
| 边界3: 非法 JSON | try/catch JSON.parse | ✅ 第713-719行 | ✅ |
| 边界4: 结构校验 | changedKey + timestamp 缺一忽略 | ✅ 第722行（+operation） | ⚠️ 更严 |
| 同步动作 | react-query refetch({changedKey}) | `reloadFromApi()` 全量重载 | ⚠️ 行为偏差 |

### 扣分明细

| 扣分 | 项 | 说明 |
|:---:|-----|------|
| -1 | `config.ts:9` 硬编码 127.0.0.1:18080 | V9.3 合规性验证 FAIL |
| -1 | reloadFromApi() 全量 vs 契约 targeted refetch | 非功能性差异但不符合契约 |
| -1 | key 校验比契约严格但未在 contract 中声明 | 文档漂移 |

---

## 3. 测试质量 — 19 / 20

| 层级 | 用例数 | 覆盖 | 状态 |
|------|:-----:|------|:----:|
| Rust services 单测 | 10 | key 校验（6+/6-）、value 校验（7+/2-）、put+get roundtrip、get not_found、delete idempotent、bulk success/rollback/empty | ✅ |
| Rust routes 集成测 | 8 | HTTP level: PUT+GET roundtrip、GET 404、PUT 400(JSON/key)、DELETE idempotent、bulk atomic/rollback/empty | ✅ |
| TypeScript contract | 11 | GET/PUT/DELETE/bulk happy+error、错误码完整性 | ✅ |
| TypeScript storage-sync | 14 | 4 边界处理 + 场景矩阵（5 类） | ✅ |
| TypeScript store | 7 | getSetting/setSetting/resetAll/subscribe/rollback | ✅ |

**扣分**: -1（缺少 Rust 层对 `validate_config_key` 前导点/尾随点/空字符串的集成级 HTTP 测试 —— 单元测试有但 routes 层无 HTTP 级覆盖）

---

## 4. 代码质量 — 13 / 15

| 检查项 | 结果 | 备注 |
|--------|------|------|
| Rust 文件行数 | types.rs 44L / services.rs 281L / routes.rs 441L | ✅ 合理 |
| Rust 错误处理 | `Result<_, String>` + `sqlx::Error` 转换 | ✅ 规范 |
| SQLite 事务 | `pool.begin()` → `tx.commit()` 正确使用 | ✅ |
| Store 乐观更新回滚 | `catch` 中 `set(previousValue)` + notify | ✅ |
| TODO/FIXME/HACK | 0 命中 | ✅ |
| 跨标签页回环保护 | 同标签页不触发 `storage` 事件 | ✅（W3C 标准保证） |
| tsc 类型错误 | `appConfigStore.ts:375` unused `results` | ❌ -1 |
| SSR 环境通用性 | config.ts 有 window 检测 + 回退 URL | ⚠️ -1（回退地址硬编码） |

---

## 5. 安全性 — 14 / 15

| 检查项 | 结果 | 备注 |
|--------|------|------|
| SQL 注入 | ✅ 100% 参数化查询（`?` + `.bind()`） | 无字符串拼接 SQL |
| 输入校验 — key | `[a-z0-9._]+` + 首字母小写 + 禁止尾随点 | ✅ 双重防护 |
| 输入校验 — value | `serde_json::from_str` JSON 解析 | ✅ 拒绝非法 JSON |
| bulk JSON body | serde Deserialize 自动拒绝非 JSON | ✅ |
| 密钥/Token 泄露 | 0 命中 | ✅ |
| 权限检查 | N/A（本地桌面应用，所有端点公开） | ✅ 符合设计 |
| 硬编码地址 | `127.0.0.1:18080` 仅 SSR 回退 | ⚠️ -1 |

---

## Visual Gate

> UI 审查通过 N/A 预声明（reviewer.md V9.1）。

- SystemSettingsPage.tsx: CategoryNav + SettingsGroup 布局 ✅
- 控件类型完整：switch / select / slider / number / text ✅
- 搜索过滤功能 ✅
- 空状态提示 ✅

---

## 归档门禁（3 项）

| # | 门禁 | 状态 | 说明 |
|---|------|------|------|
| AR1 | scorecard 存在且 ≥ 80 分 | ✅ | 90/100 |
| AR2 | DOC SYNC 已执行 | ⚠️ | docs diff 仅 INDEX.md + tasks.md LF 转换，未发现 DOCSMAP 更新 |
| AR3 | spec-merge.py 已调用 | ❌ | `python scripts/spec-merge.py` 不存在 |

---

## 总分：90 / 100 🟡 PASS WITH ISSUES

| 维度 | 得分 | 满分 | 占比 |
|------|:---:|:---:|:---:|
| Spec 对齐 | 22 | 25 | 88% |
| 契约一致 | 22 | 25 | 88% |
| 测试质量 | 19 | 20 | 95% |
| 代码质量 | 13 | 15 | 87% |
| 安全性 | 14 | 15 | 93% |
| **总计** | **90** | **100** | **90%** |

---

## 待修复项（回退 implementer）

| # | 严重度 | 描述 | 位置 |
|---|:---:|------|------|
| F1 | 🔴 FAIL | spec.md Closure Checklist 未更新：1-6, 8 仍 ⏳ | `spec.md:143-151` |
| F2 | 🔴 FAIL | tsc 错误：unused `results` 变量 | `appConfigStore.ts:375` |
| F3 | 🟡 WARN | 硬编码 127.0.0.1:18080 回退地址 | `config.ts:9` |
| F4 | 🟡 WARN | reloadFromApi() 全量重载 vs 契约 targeted refetch | `appConfigStore.ts:734` |
| F5 | 🟡 WARN | key 校验偏差未声明（contract 说 [a-z0-9._]+，实现更严） | `services.rs:12-31` vs `validation-rules.md §2.1` |

---

## 回流判定

> 按 reviewer.md 回流判定树：2 个 FAIL + 3 个 WARN。

- **F1 (FAIL)**: 回流 implementer — 更新 spec.md Closure Checklist
- **F2 (FAIL)**: 回流 implementer — 修复 unused variable
- **F3-F5 (WARN)**: 建议修复但非阻塞，需用户确认
