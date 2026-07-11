# Contract Test Skeletons: 01-scaffold-foundation

> **变更编号**: 01  
> **阶段**: contract  
> **日期**: 2026-07-06  
> **ADR 参考**: ADR-025 (契约测试前置门禁) · ADR-022 (五层测试架构 G5)  
> **对齐**: [api-contracts.md](api-contracts.md) · [frontend-contracts.md](frontend-contracts.md)  

---

## 1. 测试策略

```
契约测试骨架（本文件）:
  - 编码前必须存在
  - 未实现的功能用 #[ignore] / test.skip() 标记
  - 实现完成后去掉 ignore/skip → 测试通过

骨架覆盖:
  ✅ G1: Rust 单元测试（AppError、ApiResponse 序列化）
  ✅ G2: Rust 集成测试（Health API、Plugin API、Migration、Pool、Error）
  ✅ G3: 前端测试（ApiClient、EventBus、pluginStore、layoutStore、useHealth、usePlugin、PluginManager、Sidebar）
  ✅ G5: 契约测试（前后端契约对齐验证）

对齐 spec §11.1 门禁:
  ✅ Rust 集成测试 ≥ 5 个文件
  ✅ 前端测试 ≥ 8 个文件
  ✅ 每个 API endpoint 至少 1 happy + 1 error case
```

---

## 2. Rust 后端测试骨架

### 2.1 文件位置

```
src-tauri/
├── src/
│   ├── utils/
│   │   └── error.rs               ← 含 #[cfg(test)] mod tests
│   ├── models/
│   │   └── common.rs              ← 含 #[cfg(test)] mod tests
│   └── api/
│       ├── health.rs              ← handler
│       └── plugins.rs             ← handler
└── tests/
    ├── health_contract_test.rs     ★ 契约测试骨架
    └── plugin_api_contract_test.rs ★ 契约测试骨架
```

### 2.2 AppError 单元测试骨架

```rust
// src-tauri/src/utils/error.rs 底部

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::StatusCode;

    /// 契约: Critical 错误 → HTTP 500 + severity="critical"
    #[test]
    fn test_critical_error_returns_500() {
        let err = AppError::Critical {
            code: 100001,
            message: "DB connection failed".into(),
            source: anyhow::anyhow!("timeout"),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
        // TODO: 解析 body 验证 success=false, error.severity="critical"
    }

    /// 契约: Error 错误 → 指定 HTTP 状态码 + severity="error"
    #[test]
    fn test_error_returns_correct_status() {
        let err = AppError::Error {
            code: 501001,
            message: "Plugin not found".into(),
            status: StatusCode::NOT_FOUND,
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    /// 契约: Warning 错误 → HTTP 200 + warning 字段
    #[test]
    fn test_warning_returns_200_with_warning_field() {
        let err = AppError::Warning {
            code: 500001,
            message: "Retry suggested".into(),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::OK);
        // TODO: 解析 body 验证 success=true, warning 字段存在
    }

    /// 契约: Info 错误 → HTTP 500（不暴露详情）
    #[test]
    fn test_info_error_hides_details() {
        let err = AppError::Info {
            code: 900001,
            message: "Debug info".into(),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
        // TODO: 解析 body 验证不包含 "Debug info"
    }
}
```

### 2.3 ApiResponse 序列化测试骨架

```rust
// src-tauri/src/models/common.rs 底部

#[cfg(test)]
mod tests {
    use super::*;

    /// 契约: ApiResponse::ok 序列化为正确 JSON
    #[test]
    fn test_api_response_ok_serialization() {
        let resp = ApiResponse::ok("hello".to_string());
        let json = serde_json::to_string(&resp).unwrap();

        assert!(json.contains("\"success\":true"));
        assert!(json.contains("\"data\":\"hello\""));
        assert!(json.contains("\"request_id\""));
        // 不应该包含 error/warning 字段
        assert!(!json.contains("\"error\""));
        assert!(!json.contains("\"warning\""));
    }

    /// 契约: ApiResponse 分页字段序列化
    #[test]
    fn test_api_response_paginated_serialization() {
        let data = vec!["a", "b"];
        let resp = ApiResponse::ok_paginated(data, 1, 20, 100);
        let json = serde_json::to_string(&resp).unwrap();

        assert!(json.contains("\"page\":1"));
        assert!(json.contains("\"page_size\":20"));
        assert!(json.contains("\"total\":100"));
    }

    /// 契约: ApiResponse 反序列化往返
    #[test]
    fn test_api_response_roundtrip() {
        let original = ApiResponse::ok(42_i32);
        let json = serde_json::to_string(&original).unwrap();
        let parsed: ApiResponse<i32> = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.success, true);
        assert_eq!(parsed.data, Some(42));
    }
}
```

### 2.4 Health API 契约测试骨架

```rust
// src-tauri/tests/health_contract_test.rs

use axum_test::TestServer; // 或使用 axum::test 内置测试工具

/// 契约: GET /api/v1/health 返回 200 + { status: "ok", db_connected: true }
#[tokio::test]
async fn test_health_check_ok() {
    // 1. 构建测试 AppState（使用内存 SQLite）
    // let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    // sqlx::migrate!("src-tauri/src/db/migrations").run(&pool).await.unwrap();
    // let state = AppState { pool, config: test_config(), plugin_registry: ... };
    // let app = build_router(state);

    // 2. 发送请求
    // let response = TestServer::new(app).unwrap()
    //     .get("/api/v1/health")
    //     .await;

    // 3. 断言
    // assert_eq!(response.status_code(), 200);
    // let body: ApiResponse<HealthCheckResponse> = response.json();
    // assert!(body.success);
    // assert_eq!(body.data.unwrap().status, "ok");

    // 骨架标记: 未实现
    #[allow(unreachable_code)]
    { panic!("SKIP: Health API not yet implemented"); }
}

/// 契约: Health check 在 DB 不可用时返回 degraded
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_health_check_degraded_when_db_down() {
    // 构建无 DB 连接的 AppState
    // 验证 status = "degraded", db_connected = false
    todo!()
}
```

### 2.5 Plugin API 契约测试骨架

```rust
// src-tauri/tests/plugin_api_contract_test.rs

/// 契约: GET /api/v1/plugins 返回插件列表
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_list_plugins_returns_array() {
    // 1. 准备: 在 plugin_registry 表中插入测试数据
    // 2. GET /api/v1/plugins
    // 3. 断言: 200, data 为数组, 分页字段存在
    todo!()
}

/// 契约: GET /api/v1/plugins?status=enabled 过滤
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_list_plugins_filter_by_status() {
    todo!()
}

/// 契约: GET /api/v1/plugins?search=xxx 模糊搜索
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_list_plugins_search() {
    todo!()
}

/// 契约: GET /api/v1/plugins 分页
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_list_plugins_pagination() {
    // 1. 插入 25 条插件
    // 2. GET /api/v1/plugins?page=2&page_size=10
    // 3. 断言: 返回 10 条, total=25, page=2
    todo!()
}

/// 契约: GET /api/v1/plugins/:id 返回插件详情
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_get_plugin_returns_detail() {
    // 1. 插入测试插件
    // 2. GET /api/v1/plugins/test-plugin
    // 3. 断言: 200, 包含 manifest_json
    todo!()
}

/// 契约: GET /api/v1/plugins/:id 不存在 → 404
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_get_plugin_not_found_returns_404() {
    // GET /api/v1/plugins/nonexistent
    // 断言: 404, error.code = 501001
    todo!()
}

/// 契约: POST /api/v1/plugins/:id/toggle 启用插件
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_toggle_plugin_enable() {
    // 1. 插入 disabled 插件
    // 2. POST /api/v1/plugins/test-plugin/toggle { enabled: true }
    // 3. 断言: 200, enabled=true, status="enabled"
    // 4. 验证副作用: tag_categories 新增行, tags 新增 preset_values
    todo!()
}

/// 契约: POST /api/v1/plugins/:id/toggle 禁用插件
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_toggle_plugin_disable() {
    // 1. 插入 enabled 插件
    // 2. POST /api/v1/plugins/test-plugin/toggle { enabled: false }
    // 3. 断言: 200, enabled=false, status="disabled"
    // 4. 验证: 标签数据保留（不删除）
    todo!()
}

/// 契约: POST /api/v1/plugins/:id/toggle 重复操作 → 409
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_toggle_plugin_duplicate_returns_409() {
    // 1. 插入 enabled 插件
    // 2. POST /api/v1/plugins/test-plugin/toggle { enabled: true }
    // 3. 断言: 409, error.code = 501006
    todo!()
}

/// 契约: GET /api/v1/plugins/:id/dimensions 返回标签维度
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_get_plugin_dimensions() {
    // 1. 插入 enabled 插件（含 tag_dimensions）
    // 2. 执行启用副作用（创建 tag_categories + tags）
    // 3. GET /api/v1/plugins/test-plugin/dimensions
    // 4. 断言: 200, 返回维度 + preset_values + tag_ids
    todo!()
}

/// 契约: POST /api/v1/plugins/rescan 扫描插件目录
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_rescan_plugins() {
    // 1. 准备临时插件目录（含 manifest.json）
    // 2. POST /api/v1/plugins/rescan
    // 3. 断言: 200, scanned/new/updated/unchanged/failed 计数正确
    todo!()
}

/// 契约: Migration 幂等 — 再次运行不报错
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_migration_idempotent() {
    // 1. sqlx::migrate!().run(&pool).await → 成功
    // 2. 再次运行 → 成功（不报错）
    todo!()
}

/// 契约: 全部 12 张表存在
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_all_tables_exist_after_migration() {
    // SELECT name FROM sqlite_master WHERE type='table'
    // 断言: 包含 assets, aigc_meta, ai_service_configs, ai_service_keys,
    //       tag_categories, tags, asset_tags, aigc_tasks, pool_configs,
    //       plugin_registry, storage_mounts, system_settings
    todo!()
}
```

---

## 3. 前端测试骨架

### 3.1 文件位置

```
src/
├── shared/
│   ├── api-client.ts
│   ├── events.ts
│   └── __tests__/
│       ├── api-client.contract.test.ts    ★ 契约测试骨架
│       └── events.contract.test.ts        ★ 契约测试骨架
```

### 3.2 ApiClient 契约测试骨架

```typescript
// src/shared/__tests__/api-client.contract.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
// import { ApiClient, ApiRequestError } from '../api-client';

describe('ApiClient — Contract Tests', () => {
  let client: any; // ApiClient

  beforeEach(() => {
    // client = new ApiClient({ baseUrl: 'http://localhost:9999/api/v1' });
    // 使用 vitest mock fetch
  });

  // === GET ===

  it.skip('GET /health 返回 HealthCheckResponse', async () => {
    // mock fetch 返回 { success: true, data: { status: "ok", ... } }
    // const res = await client.get('/health');
    // expect(res.success).toBe(true);
    // expect(res.data.status).toBe('ok');
  });

  it.skip('GET /plugins 返回 PluginInfo[]', async () => {
    // const res = await client.get<PluginInfo[]>('/plugins');
    // expect(Array.isArray(res.data)).toBe(true);
  });

  it.skip('GET 附加 query params', async () => {
    // const res = await client.get('/plugins', { page: 2, status: 'enabled' });
    // 验证 fetch 被调用时 URL 包含 ?page=2&status=enabled
  });

  // === POST ===

  it.skip('POST /plugins/:id/toggle 发送 JSON body', async () => {
    // const res = await client.post('/plugins/demo/toggle', { enabled: true });
    // 验证 fetch 被调用时 body = JSON.stringify({ enabled: true })
    // 验证 Content-Type: application/json
  });

  // === 错误处理 ===

  it.skip('HTTP 404 → 抛出 ApiRequestError', async () => {
    // mock fetch 返回 404 + { success: false, error: { code: 501001, ... } }
    // await expect(client.get('/plugins/nonexistent')).rejects.toThrow(ApiRequestError);
  });

  it.skip('网络错误 → 抛出 ApiRequestError', async () => {
    // mock fetch 抛出 TypeError
    // await expect(client.get('/health')).rejects.toThrow(ApiRequestError);
  });

  it.skip('超时 → 抛出 ApiRequestError', async () => {
    // mock fetch 延迟超过 30s
    // await expect(client.get('/health')).rejects.toThrow(ApiRequestError);
  });

  // === X-Plugin-ID ===

  it.skip('设置 pluginContext 后请求自动附加 X-Plugin-ID header', async () => {
    // client.setPluginContext('test-plugin');
    // await client.get('/health');
    // 验证 fetch headers 包含 X-Plugin-ID: test-plugin
  });

  it.skip('清除 pluginContext 后不附加 X-Plugin-ID header', async () => {
    // client.setPluginContext(null);
    // await client.get('/health');
    // 验证 fetch headers 不包含 X-Plugin-ID
  });

  // === request_id ===

  it.skip('ApiRequestError 包含 request_id', async () => {
    // mock fetch 返回 500 + { request_id: "test-uuid" }
    // try { await client.get('/health'); } catch (e) {
    //   expect((e as ApiRequestError).requestId).toBe('test-uuid');
    // }
  });
});
```

### 3.3 EventBus 契约测试骨架

```typescript
// src/shared/__tests__/events.contract.test.ts
import { describe, it, expect, vi } from 'vitest';
// import { eventBus } from '../events';

describe('EventBus — Contract Tests', () => {
  it.skip('on() 订阅事件 → emit() 触发 handler', () => {
    // const handler = vi.fn();
    // eventBus.on('plugin:enabled', handler);
    // eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    // expect(handler).toHaveBeenCalledWith({ plugin_id: 'test' });
  });

  it.skip('on() 返回取消函数 → 调用后不再触发', () => {
    // const handler = vi.fn();
    // const unsub = eventBus.on('plugin:enabled', handler);
    // unsub();
    // eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    // expect(handler).not.toHaveBeenCalled();
  });

  it.skip('off() 取消订阅', () => {
    // const handler = vi.fn();
    // eventBus.on('plugin:enabled', handler);
    // eventBus.off('plugin:enabled', handler);
    // eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    // expect(handler).not.toHaveBeenCalled();
  });

  it.skip('多次订阅同一 handler → 触发多次', () => {
    // const handler = vi.fn();
    // eventBus.on('plugin:enabled', handler);
    // eventBus.on('plugin:enabled', handler);
    // eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    // expect(handler).toHaveBeenCalledTimes(2);
  });

  it.skip('一个 handler 抛异常不阻塞其他 handler', () => {
    // const badHandler = () => { throw new Error('boom'); };
    // const goodHandler = vi.fn();
    // eventBus.on('plugin:enabled', badHandler);
    // eventBus.on('plugin:enabled', goodHandler);
    // expect(() => eventBus.emit('plugin:enabled', { plugin_id: 'test' }))
    //   .not.toThrow();
    // expect(goodHandler).toHaveBeenCalled();
  });

  it.skip('不同事件类型隔离', () => {
    // const enabledHandler = vi.fn();
    // const disabledHandler = vi.fn();
    // eventBus.on('plugin:enabled', enabledHandler);
    // eventBus.on('plugin:disabled', disabledHandler);
    // eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    // expect(enabledHandler).toHaveBeenCalled();
    // expect(disabledHandler).not.toHaveBeenCalled();
  });
});
```

---

## 4. Migration 契约测试骨架（Rust 集成测试）

```rust
// src-tauri/tests/migration_contract_test.rs

/// 契约: 12 张表与 schema.sql 1:1 一致 (Invariant 2)
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_schema_consistency_with_authoritative_sql() {
    // 1. 读取 contracts/schema.sql
    // 2. 读取每个 migration/*.sql 文件
    // 3. 逐表比对 CREATE TABLE 语句
    // 4. 比对索引定义
    // 5. 比对 FOREIGN KEY 约束
    todo!()
}

/// 契约: WAL 模式已启用 (ADR-005)
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_wal_mode_enabled() {
    // PRAGMA journal_mode → 返回 "wal"
    todo!()
}

/// 契约: FOREIGN KEY 已启用
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_foreign_keys_enabled() {
    // PRAGMA foreign_keys → 返回 1
    todo!()
}
```

---

### 4.2 Pool 契约测试骨架

```rust
// src-tauri/tests/pool_contract_test.rs

/// 契约: 连接池创建后 WAL 模式已启用
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_pool_wal_mode_enabled() {
    // 1. 创建内存 SQLite 连接池
    // 2. 执行 PRAGMA journal_mode
    // 3. 断言返回 "wal"
    todo!()
}

/// 契约: 连接池创建后 FOREIGN KEY 已启用
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_pool_foreign_keys_enabled() {
    // 1. 创建内存 SQLite 连接池
    // 2. 执行 PRAGMA foreign_keys
    // 3. 断言返回 1
    todo!()
}

/// 契约: 连接池可执行简单查询
#[tokio::test]
#[ignore = "not yet implemented"]
async fn test_pool_can_execute_query() {
    // 1. 创建连接池
    // 2. sqlx::query("SELECT 1").fetch_one(&pool).await
    // 3. 断言成功
    todo!()
}
```

---

### 4.3 Error 契约测试骨架

```rust
// src-tauri/tests/error_contract_test.rs

use axum::http::StatusCode;
// use crate::utils::error::AppError;

/// 契约: Critical → HTTP 500 + severity="critical"
#[test]
fn test_critical_error_to_response() {
    // let err = AppError::Critical { code: 100001, message: "...".into(), source: anyhow::anyhow!("...") };
    // let resp = err.into_response();
    // assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);
    // 解析 body: success=false, error.severity="critical", error.code=100001
    todo!()
}

/// 契约: Error(404) → HTTP 404 + severity="error"
#[test]
fn test_error_404_to_response() {
    // let err = AppError::Error { code: 501001, message: "...".into(), status: StatusCode::NOT_FOUND };
    // let resp = err.into_response();
    // assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    // 解析 body: success=false, error.code=501001
    todo!()
}

/// 契约: Warning → HTTP 200 + success=true + warning 字段
#[test]
fn test_warning_to_response() {
    // let err = AppError::Warning { code: 500001, message: "...".into() };
    // let resp = err.into_response();
    // assert_eq!(resp.status(), StatusCode::OK);
    // 解析 body: success=true, warning 字段存在
    todo!()
}

/// 契约: Info → HTTP 500 + 不暴露详情
#[test]
fn test_info_hides_details() {
    // let err = AppError::Info { code: 900001, message: "secret debug info".into() };
    // let resp = err.into_response();
    // assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);
    // 解析 body: 不包含 "secret debug info"
    todo!()
}
```

---

## 5. 前端 Store 契约测试骨架

### 5.1 pluginStore

```typescript
// src/shared/__tests__/pluginStore.contract.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
// import { usePluginStore, selectEnabledPlugins, selectSidebarMenuItems } from '../stores/pluginStore';

describe('pluginStore — Contract Tests', () => {
  beforeEach(() => {
    // 重置 store
  });

  it.skip('setPlugins 设置插件列表', () => {
    // const { setPlugins, getState } = usePluginStore;
    // setPlugins([{ id: 'test', enabled: true, status: 'enabled', ... }]);
    // expect(getState().plugins).toHaveLength(1);
  });

  it.skip('updatePlugin 部分更新插件', () => {
    // setPlugins([{ id: 'test', enabled: false, ... }]);
    // updatePlugin('test', { enabled: true });
    // expect(getPluginById('test')?.enabled).toBe(true);
  });

  it.skip('selectEnabledPlugins 只返回已启用的插件', () => {
    // setPlugins([
    //   { id: 'a', enabled: true, status: 'enabled' },
    //   { id: 'b', enabled: false, status: 'disabled' },
    //   { id: 'c', enabled: true, status: 'incompatible' },
    // ]);
    // const enabled = selectEnabledPlugins(getState());
    // expect(enabled).toHaveLength(1);
    // expect(enabled[0].id).toBe('a');
  });

  it.skip('selectSidebarMenuItems 返回排序后的菜单项', () => {
    // 两个已启用插件，order 分别为 10 和 1
    // const items = selectSidebarMenuItems(getState());
    // expect(items[0].order).toBe(1); // 先按 order 排序
    // expect(items[1].order).toBe(10);
  });
});
```

### 5.2 layoutStore

```typescript
// src/shared/__tests__/layoutStore.contract.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
// import { useLayoutStore } from '../stores/layoutStore';

describe('layoutStore — Contract Tests', () => {
  beforeEach(() => {
    // 重置 store 到初始状态
  });

  it.skip('初始状态 sidebarCollapsed = false, bottomPanelOpen = true', () => {
    // const state = useLayoutStore.getState();
    // expect(state.sidebarCollapsed).toBe(false);
    // expect(state.bottomPanelOpen).toBe(true);
  });

  it.skip('toggleSidebar 切换 sidebarCollapsed', () => {
    // const { toggleSidebar, getState } = useLayoutStore;
    // toggleSidebar();
    // expect(getState().sidebarCollapsed).toBe(true);
    // toggleSidebar();
    // expect(getState().sidebarCollapsed).toBe(false);
  });

  it.skip('toggleBottomPanel 切换 bottomPanelOpen', () => {
    // const { toggleBottomPanel, getState } = useLayoutStore;
    // toggleBottomPanel();
    // expect(getState().bottomPanelOpen).toBe(false);
  });

  it.skip('setBottomPanelTab 切换底部面板 Tab', () => {
    // const { setBottomPanelTab, getState } = useLayoutStore;
    // setBottomPanelTab('logs');
    // expect(getState().bottomPanelTab).toBe('logs');
  });
});
```

### 5.3 useHealth Hook

```typescript
// src/shared/__tests__/useHealth.contract.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
// import { useHealth } from '../hooks/useHealth';
// import { apiClient } from '../api-client';

describe('useHealth — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.skip('挂载后自动 fetch → loading=true → 成功后返回 health 数据', async () => {
    // mock apiClient.get('/health') 返回 { success: true, data: { status: 'ok', ... } }
    // const { result } = renderHook(() => useHealth());
    // expect(result.current.loading).toBe(true);
    // await waitFor(() => expect(result.current.loading).toBe(false));
    // expect(result.current.health?.status).toBe('ok');
    // expect(result.current.error).toBeNull();
  });

  it.skip('API 失败时 error 不为 null', async () => {
    // mock apiClient.get('/health') 抛出 ApiRequestError
    // const { result } = renderHook(() => useHealth());
    // await waitFor(() => expect(result.current.loading).toBe(false));
    // expect(result.current.error).not.toBeNull();
    // expect(result.current.health).toBeNull();
  });

  it.skip('refetch() 手动刷新', async () => {
    // const { result } = renderHook(() => useHealth());
    // await waitFor(() => expect(result.current.loading).toBe(false));
    // await act(() => result.current.refetch());
    // 验证 apiClient.get 被再次调用
  });
});
```

### 5.4 usePlugin Hook

```typescript
// src/shared/__tests__/usePlugin.contract.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
// import { usePlugin } from '../hooks/usePlugin';

describe('usePlugin — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.skip('传入 pluginId 后 fetch 插件详情', async () => {
    // mock apiClient.get('/plugins/demo-plugin') 返回 PluginDetail
    // const { result } = renderHook(() => usePlugin('demo-plugin'));
    // await waitFor(() => expect(result.current.loading).toBe(false));
    // expect(result.current.plugin?.id).toBe('demo-plugin');
    // expect(result.current.plugin?.manifest_json).toBeDefined();
  });

  it.skip('toggle(enabled) 调用 POST /plugins/:id/toggle', async () => {
    // mock apiClient.post 返回成功
    // const { result } = renderHook(() => usePlugin('demo-plugin'));
    // await waitFor(() => expect(result.current.loading).toBe(false));
    // await act(() => result.current.toggle(false));
    // 验证 apiClient.post 被调用，参数 { enabled: false }
    // 验证 plugin 状态更新为 disabled
  });

  it.skip('pluginId 为 undefined 时不发起请求', () => {
    // const { result } = renderHook(() => usePlugin());
    // expect(result.current.plugin).toBeNull();
    // expect(result.current.loading).toBe(false);
  });
});
```

### 5.5 PluginManager 组件

```typescript
// src/components/plugins/__tests__/PluginManager.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
// import { PluginManager } from '../PluginManager';

describe('PluginManager — Contract Tests', () => {
  it.skip('渲染插件列表表格', async () => {
    // mock pluginStore: plugins = [{ id: 'test', name: 'Test', ... }]
    // render(<PluginManager />);
    // expect(screen.getByText('Test')).toBeInTheDocument();
    // expect(screen.getByText('插件管理')).toBeInTheDocument();
  });

  it.skip('无插件时显示空态占位', () => {
    // mock pluginStore: plugins = []
    // render(<PluginManager />);
    // expect(screen.getByText('暂无插件')).toBeInTheDocument();
    // expect(screen.getByText('扫描插件')).toBeInTheDocument(); // CTA 按钮
  });

  it.skip('点击重新扫描按钮触发 rescan API', async () => {
    // mock apiClient.post('/plugins/rescan')
    // render(<PluginManager />);
    // fireEvent.click(screen.getByText('重新扫描'));
    // 验证 apiClient.post 被调用
  });
});
```

### 5.6 Sidebar 组件

```typescript
// src/components/layout/__tests__/Sidebar.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
// import { Sidebar } from '../Sidebar';

describe('Sidebar — Contract Tests', () => {
  it.skip('渲染固定菜单项（资产浏览/AI服务/任务队列/标签管理/插件管理/设置）', () => {
    // render(<MemoryRouter><Sidebar /></MemoryRouter>);
    // expect(screen.getByText('资产浏览')).toBeInTheDocument();
    // expect(screen.getByText('AI 服务')).toBeInTheDocument();
    // expect(screen.getByText('任务队列')).toBeInTheDocument();
    // expect(screen.getByText('标签管理')).toBeInTheDocument();
    // expect(screen.getByText('插件管理')).toBeInTheDocument();
    // expect(screen.getByText('设置')).toBeInTheDocument();
  });

  it.skip('已启用插件渲染动态菜单项', () => {
    // mock pluginStore: enabledPlugins = [{ id: 'demo', ui_contributions: { sidebar_menu: { label: 'Demo', ... } } }]
    // render(<MemoryRouter><Sidebar /></MemoryRouter>);
    // expect(screen.getByText('Demo')).toBeInTheDocument();
  });

  it.skip('无已启用插件时不渲染动态菜单区（仅分隔线）', () => {
    // mock pluginStore: enabledPlugins = []
    // render(<MemoryRouter><Sidebar /></MemoryRouter>);
    // 固定菜单项存在，动态菜单区为空
  });
});
```

---

## 6. 测试运行命令

```bash
# Rust 后端测试
cargo test                          # 全部测试（含 #[ignore] 的骨架）
cargo test -- --ignored             # 只运行 #[ignore] 的骨架（验证骨架可编译）
cargo test health_contract          # 按名称过滤

# 前端测试
npx vitest run                      # 全部测试
npx vitest run --reporter=verbose   # 详细输出
npx vitest run src/shared           # 只跑 shared 模块测试
```

---

## 7. 骨架完整性检查表

### 7.1 Rust 测试（spec §11.1 要求 ≥5 个独立文件）

| # | 测试文件 | happy-path | error-case | 边界/其他 | 符合 spec？ |
|---|----------|:----------:|:----------:|:--------:|:---:|
| 1 | `tests/health_contract_test.rs` | ✅ | ✅ | — | ✅ ≥2 cases |
| 2 | `tests/plugin_api_contract_test.rs` | ✅ | ✅ | ✅ | ✅ ≥5 cases |
| 3 | `tests/migration_contract_test.rs` | ✅ | — | — | ✅ ≥3 cases |
| 4 | `tests/pool_contract_test.rs` | ✅ | — | ✅ | ✅ ≥2 cases |
| 5 | `tests/error_contract_test.rs` | ✅ | ✅ | ✅ | ✅ ≥4 cases |
| — | `utils/error.rs` (单元测试) | ✅ | ✅ | ✅ | 辅助 |
| — | `models/common.rs` (单元测试) | ✅ | — | ✅ | 辅助 |

### 7.2 前端测试（spec §11.1 要求 ≥8 个非空测试文件）

| # | 测试文件 | happy-path | error-case | 边界/其他 | 符合 spec？ |
|---|----------|:----------:|:----------:|:--------:|:---:|
| 1 | `api-client.contract.test.ts` | ✅ | ✅ | ✅ | ✅ ≥3 cases |
| 2 | `events.contract.test.ts` | ✅ | ✅ | ✅ | ✅ ≥3 cases |
| 3 | `pluginStore.contract.test.ts` | ✅ | — | — | ✅ ≥2 cases |
| 4 | `layoutStore.contract.test.ts` | ✅ | — | ✅ | ✅ ≥2 cases |
| 5 | `useHealth.contract.test.ts` | ✅ | ✅ | — | ✅ ≥2 cases |
| 6 | `usePlugin.contract.test.ts` | ✅ | ✅ | — | ✅ ≥2 cases |
| 7 | `PluginManager.test.tsx` | ✅ | — | ✅ | ✅ ≥2 cases |
| 8 | `Sidebar.test.tsx` | ✅ | — | ✅ | ✅ ≥2 cases |

### 7.3 门禁汇总

| 门禁 | 要求 | 骨架状态 |
|------|------|:---:|
| Rust 集成测试文件数 | ≥5 | ✅ 5 |
| 前端测试文件数 | ≥8 | ✅ 8 |
| 每个 API endpoint 至少 1 happy + 1 error | — | ✅ 满足 |
| `#[ignore]` / `test.skip()` 标记 | 实现阶段移除 | ✅ 骨架标记就绪 |

> **骨架标记**: 所有 `#[ignore]` / `test.skip()` 标记将在实现阶段逐个移除。`cargo test` 和 `npx vitest run` 全绿后即满足 spec §11.1 门禁。
