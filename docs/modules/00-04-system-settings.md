---
layer: fact
---

# 00-04 — 系统设置（System Settings）

> **版本**: v1.0.0
> **日期**: 2026-07-24
> **状态**: 🟢 **实现完成**（00-04-system-settings 实施 + Review 修复完成，5 项 P0/P1 全部修复）
> **依赖**: 00-02-app-shell（App Shell 容器 + ModuleDef 注册）、00-03-diagnostic（sourceHealthConfig migrate）、Tauri/Rust/Axum/SQLite
> **被依赖**: 02-01-deepagents-infra（编排层 agent 读取 `agent.default_model`）
> **提供方**: `src-tauri/src/modules/settings/`（4 endpoints + bulk）+ `src/shared/api/config.ts`（前端 client）
> **消费方**: SystemSettingsPage（前端 React UI）+ useAppConfigStore（zustand 持久化 store）

---

## §0 摘要

- **功能**: 运行时 KV 配置（system_settings 表 4 endpoint）+ useAppConfigStore 持久化（API 后端）+ SystemSettingsPage UI + agent LLM schema + 跨标签页同步
- **职责**: 全局配置中心；agent LLM 默认项入口；模块贡献的设置项聚合
- **状态**: 🟢 Implement 完成（spec 🟢 review，4 E2E 全部就位，22/22 unit + integration tests pass，0 TSC errors，5 项 Review fail 全部修复）
- **DoD**: 4 REST endpoint + bulk 事务 + SystemSettingsPage + ModuleConfigContribution 协议 + 跨标签页 storage 事件同步 + 4 E2E 验收

> **何时读**: 改运行时配置 / 加新设置项 / 接入 agent LLM 默认 / 调试跨标签页同步
> **不读**: 写资产管理 / 任务队列（独立模块）| [返回 INDEX](../INDEX.md)

---

## 1. 职责边界

系统设置模块是全平台的**运行时配置中心**，将原本散落在 localStorage 的 Zustand 持久化目标统一迁移到后端 `system_settings` 表（SQLite migration 012）。

**做什么**:
- 提供 4 REST 端点（GET/PUT/DELETE 单条 + POST bulk 事务批量）
- 前端 `useAppConfigStore` 通过 `/api/v1/config/{key}` 持久化（替代 localStorage）
- `SystemSettingsPage` 提供分组 UI（通用/Agent/显示），按 ModuleConfigContribution 协议聚合
- 跨标签页同步：W3C StorageEvent → reloadFromApi（4 边界处理）
- agent LLM 默认项：启动/重连时读取 `agent.default_model` / `agent.default_provider` / `agent.system_prompt_suffix`

**不做什么**:
- 不做 Key 池轮询（与 `ai_service_configs` 表解耦，INV-SET-02）
- 不做 plugin 配置（plugin 自己注册 ModuleConfigContribution）
- 不做用户偏好/隐私设置（未来 P2 增量）
- 不做配置版本迁移（migrate 策略通过 `validateSourceHealthConfig` 等专项函数）

---

## 2. 数据库表结构

> 权威源: `docs/contracts/schema.sql` §12 + `src-tauri/src/db/migrations/012_system_settings.sql`

```sql
CREATE TABLE system_settings (
    key         TEXT PRIMARY KEY,                    -- 'section.field' 格式（如 ui.theme）
    value       TEXT NOT NULL,                       -- JSON 序列化的字符串值
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 2.1 字段语义

| 字段 | 类型 | 约束 | 备注 |
|------|------|------|------|
| `key` | TEXT | PRIMARY KEY | 不允许重复，PUT 自动 upsert（INV-SET-04） |
| `value` | TEXT | NOT NULL | 必须是合法 JSON 字符串（INV-SET-01），否则返回 400 |
| `updated_at` | TEXT | NOT NULL | ISO 8601 时间戳，每次 PUT/POST bulk 更新 |

### 2.2 索引与约束

- 无额外索引（PK 即 key，覆盖 GET/PUT/DELETE 单条主路径）
- bulk 写入通过 SQLite 事务保证原子性（INV-SET-03）

### 2.3 已知 key 清单

| Key 段 | 字段 | 默认值 | 约束 | 来源 |
|--------|------|--------|------|------|
| `ui.theme` | string | `'system'` | enum: light/dark/system | CONTAINER_SETTINGS |
| `ui.diagnosticModuleEnabled` | boolean | `true` | boolean | CONTAINER_SETTINGS |
| `workbench.sidebarWidth` | number | `260` | [200, 400] | CONTAINER_SETTINGS |
| `workbench.bottomPanelHeight` | number | `200` | [100, 500] | CONTAINER_SETTINGS |
| `workbench.mobileBreakpoint` | number | `768` | [320, 1024] | CONTAINER_SETTINGS |
| `editor.fontSize` | number | `14` | [10, 32] | CONTAINER_SETTINGS |
| `diagnostic.sourceHealthThresholdMs` | number | `30000` | [5000, 300000]，step 5000 | 19-source-health-monitor |
| `diagnostic.sourceHealthCheckIntervalMs` | number | `5000` | [1000, 30000]，step 1000 | 19-source-health-monitor |
| `diagnostic.sourceHealthDiagCooldownMs` | number | `60000` | [10000, 600000]，step 10000 | 19-source-health-monitor |
| `agent.default_model` | string | `'gpt-4o'` | 由 ai_service_configs 限定 | spec REQ-2 |
| `agent.default_provider` | int | — | ai_service_configs.id 外键 | spec REQ-2 |
| `agent.system_prompt_suffix` | string | `''` | 空 = 不注入 | spec REQ-2 |

---

## 3. 4 REST 端点契约

> 权威源: `docs/specs/changes/00-04-system-settings/contracts/api-contracts.md` + `src-tauri/src/modules/settings/routes.rs`

### 3.1 GET /api/v1/config/{key}

| 维度 | 字面 |
|------|------|
| Method + Path | `GET /api/v1/config/{key}` |
| 响应 (200) | `{"key": "...", "value": "...", "updated_at": "..."}` |
| 响应 (404) | `{"error": "not_found"}` |
| 响应 (400) | `{"error": "invalid_key", "detail": "..."}` |
| 备注 | value 是 JSON 字符串（前端 deserializeValue 反序列化） |

### 3.2 PUT /api/v1/config/{key}

| 维度 | 字面 |
|------|------|
| Method + Path | `PUT /api/v1/config/{key}` |
| Body | `{"value": "..."}`（value 必须是合法 JSON 字符串） |
| 响应 (200) | `{"key": "...", "value": "...", "updated_at": "..."}` |
| 响应 (400) | `{"error": "invalid_json", "detail": "..."}` 或 `{"error": "invalid_key", ...}` |
| 备注 | upsert 语义，相同 key 覆盖（INV-SET-04） |

### 3.3 DELETE /api/v1/config/{key}

| 维度 | 字面 |
|------|------|
| Method + Path | `DELETE /api/v1/config/{key}` |
| 响应 (200) | `{"deleted": true/false}` |
| 备注 | 幂等：不存在 key 返回 `{"deleted": false}` 而非 404 |

### 3.4 POST /api/v1/config/bulk

| 维度 | 字面 |
|------|------|
| Method + Path | `POST /api/v1/config/bulk` |
| Body | `{"items": [{"key": "...", "value": "..."}, ...]}` |
| 响应 (200) | `{"written": N, "updated_at": "..."}` |
| 响应 (400) | `{"error": "bulk_atomic_fail", "detail": "...", "item_index": N}` |
| 备注 | **事务原子性**（INV-SET-03）：任一 value 非法则全部回滚，0 条写入 |

### 3.5 错误码对照

| HTTP | error code | 触发条件 |
|------|-----------|---------|
| 200 | — | 成功 |
| 400 | `invalid_key` | key 不符合 `^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$` |
| 400 | `invalid_json` | value 不是合法 JSON 字符串 |
| 400 | `bulk_atomic_fail` | bulk 中任一 value 非法，事务回滚 |
| 404 | `not_found` | GET 单条 key 不存在 |
| 500 | `internal` | sqlx 内部错误 |

---

## 4. 跨标签页同步机制

> 权威源: `docs/specs/changes/00-04-system-settings/contracts/event-contracts.md` §1-§4
> 实现: `src/shared/stores/appConfigStore.ts` 末段（window 'storage' listener）

### 4.1 同步流程

```
Tab A                              Tab B
  │                                  │
  │ setSetting('ui.theme', 'dark')    │
  │  ├─ optimistic update             │
  │  └─ PUT /api/v1/config/...        │
  │      ↓ success                    │
  │  localStorage.setItem(            │
  │    'settings:broadcast',          │
  │    {changedKey, newValue,         │
  │     operation, timestamp})        │
  │                                  │ window 'storage' event
  │                                  │  ↓
  │                                  │ handleStorageEvent
  │                                  │  ├─ 4 边界处理
  │                                  │  └─ reloadFromApi()
  │                                  │      ↓
  │                                  │ GET /api/v1/config/* (reload all)
  │                                  │  ↓
  │                                  │ store 同步新值 + notify subscribers
  │                                  │  ↓
  │                                  │ UI 自动更新（≤ 500ms）
```

### 4.2 4 边界处理

| # | 边界 | 检测 | 行为 |
|---|------|------|------|
| 1 | key 不匹配 | `event.key !== 'settings:broadcast'` | 静默忽略 |
| 2 | null | `event.newValue === null` | 静默忽略（localStorage.removeItem 信号） |
| 3 | 非法 JSON | `JSON.parse(newValue)` throw | warn + 静默忽略 |
| 4 | payload 缺字段 | `!changedKey \|\| !timestamp \|\| !operation` | warn + 静默忽略 |

### 4.3 SettingsBroadcastPayload

```typescript
interface SettingsBroadcastPayload {
  changedKey: string;      // 必填，设置项 ID
  newValue: string;        // 必填，JSON 序列化值
  operation: 'set' | 'delete';  // 必填，操作类型
  timestamp: string;       // 必填，ISO 8601
}
```

### 4.4 关键决策: 选 W3C storage 而非 BroadcastChannel

- **storage 事件**: 浏览器原生，无需显式 channel 名称，自动跨同源标签页
- **BroadcastChannel**: 需要显式 channel 名，仅同浏览器实例
- **选 storage**: 更通用（无 BroadcastChannel 的浏览器环境也工作）；不依赖 API polyfill

---

## 5. ModuleConfigContribution 协议

> 权威源: `docs/specs/changes/00-04-system-settings/contracts/store-contracts.md` + `src/shared/stores/appConfigStore.ts:112-115`

### 5.1 接口

```typescript
export interface ModuleConfigContribution {
  moduleId: string;          // 业务模块唯一 ID（如 'plugin.image-tag'）
  items: SettingItemDef[];   // 该模块贡献的设置项列表
}

export interface SettingItemDef<T = unknown> {
  id: string;                                          // 'section.field' 格式
  label: string;                                       // UI 显示名
  description?: string;                                // 提示文本
  control: 'switch' | 'select' | 'slider' | 'text' | 'number';
  defaultValue: T;
  value: T;
  controlProps?: {
    options?: Array<{ value: string | number; label: string }>;
    min?: number; max?: number; step?: number;
    pattern?: string; maxLength?: number; integer?: boolean;
  };
  category: SettingCategory;                           // 12 分类
  keywords?: string[];
}
```

### 5.2 注册 API

```typescript
// 注册（重复 moduleId 抛 E_CONFIG_MODULE_DUPLICATE）
useAppConfigStore.getState().registerContribution({
  moduleId: 'plugin.image-tag',
  items: [
    {
      id: 'plugin.image-tag.threshold',
      label: '标签识别阈值',
      control: 'slider',
      defaultValue: 0.7,
      value: 0.7,
      controlProps: { min: 0, max: 1, step: 0.05 },
      category: 'plugins',
    },
  ],
});

// 卸载
useAppConfigStore.getState().unregisterContribution('plugin.image-tag');
```

### 5.3 SystemSettingsPage 消费

SystemSettingsPage 通过 `selectContributions` selector 读取所有 contributions：

```typescript
const contributions = useAppConfigStore(selectContributions);
```

按 `item.category` 分组渲染到左侧 CategoryNav（通用/Agent/显示/插件/...）。

### 5.4 协议约束

- **不修改协议本身**: 协议字段在 `src/shared/stores/appConfigStore.ts` 锁定（spec.md INV-SET-*）
- **贡献的 item 持久化**: 协议不规定后端 key 命名（贡献方自行处理）
- **重复注册**: 抛 `E_CONFIG_MODULE_DUPLICATE`（不覆盖）
- **卸载时清理**: `unregisterContribution` 清理 contributions 记录（不影响后端 system_settings 表）

---

## 6. 关键源码对照

| 关注点 | 源码文件 |
|--------|---------|
| 后端 routes | `src-tauri/src/modules/settings/routes.rs` |
| 后端 services | `src-tauri/src/modules/settings/services.rs` |
| 后端 types | `src-tauri/src/modules/settings/types.rs` |
| migration 012 | `src-tauri/src/db/migrations/012_system_settings.sql` |
| 前端 API client | `src/shared/api/config.ts` |
| 前端 store | `src/shared/stores/appConfigStore.ts` |
| 前端页面 | `src/pages/SystemSettingsPage.tsx` |
| React Hook | `src/shared/hooks/useModuleConfig.ts` |
| 错误码 | `src/shared/errors/codes.ts` (E_CONFIG_*) |
| Diagnostic migrate | `src/shared/types/sourceHealthConfig.ts` |

---

## 7. E2E 验收清单

> Authority: `docs/specs/changes/00-04-system-settings/spec.md` E2E Checklist

- [x] **#1 单页 CRUD 闭环** — `e2e/e2e-system-settings-1-crud-loop.spec.ts` — 改 ui.theme → F5 reload → 值保持
- [x] **#2 跨标签页同步** — `e2e/e2e-system-settings-2-cross-tab.spec.ts` — tab A 改 agent.default_model → tab B 500ms 内反映
- [x] **#3 bulk 写入 + 事务回滚** — `e2e/e2e-system-settings-3-bulk-atomic.spec.ts` — 3 条合法写入 + 非法 JSON bulk 0 写入（原 3 条不受影响）
- [x] **#4 agent 重连生效** — `e2e/e2e-system-settings-4-agent-reconnect.spec.ts` — 改 model → reconnect → LLM 请求 body 含新 model

---

## 8. 测试覆盖

| 测试文件 | 用例数 | 覆盖场景 |
|---------|:-----:|---------|
| `src/__tests__/contract/useAppConfigStore.test.ts` | 7 | happy/error path + F5 回滚 + F3 mock api |
| `src/__tests__/integration/appConfig.persist.test.ts` | 8 | API PUT 触发 + storage 事件 4 边界 + payload 缺字段 |
| `src/shared/stores/__tests__/settingsStore.test.ts` | 3 | diagnostic migrate 越界/step 圆整/跨重载 |
| `e2e/e2e-system-settings-{1,2,3,4}-*.spec.ts` | 4 | 4 E2E 验收 |
| `src-tauri/tests/system_config_api_contract_test.rs` | 4+ | 4 endpoint Rust contract test |

---

## 9. ADR 引用

- [ADR-029](../adr.md#adr-029) — 四层架构（基石层，system-settings 属基石）
- [ADR-030](../adr.md#adr-030) — 模块次序重排（system-settings 提级，01 排 03 之前）

---

## 10. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-24 | 初始版本：00-04-system-settings Implement 完成后模块文档创建（DOC SYNC #4）— 含 4 endpoint + 跨标签页 storage 同步 + ModuleConfigContribution 协议 + 4 E2E |
| 2026-07-24 | Review 修复 #5：F2 文档漂移（BroadcastChannel → W3C StorageEvent）/ F5 乐观更新 3 sub-bug / F3 废弃 API mock 重写 / F1 4 E2E spec 创建 |
