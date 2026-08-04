---
layer: fact
---

# Test Skeleton — 00-01-foundation 契约测试骨架

> 格式：ADDED（Review） | 变更走 ADDITIVE 流程
> 测试框架：Rust: `cargo test`（`src-tauri/src/api/*.rs` 内嵌 `#[cfg(test)]`）
> 前端: `vitest` + `@testing-library/react`（`src/components/00-foundation/__tests__/`）

---

## §1 API 端点契约测试（Rust 后端 — `src-tauri/`）

### 1.1 Health 端点

```rust
// 文件: src-tauri/src/api/health.rs（已在文件内嵌 #[cfg(test)] mod tests）
// 骨架增量:

#[cfg(test)]
mod health_contract_tests {
    use super::*;
    // ... 复用现有 test_app() fixture

    #[tokio::test]
    async fn health_ok_returns_status_ok_when_db_connected() {
        // Given: 测试 app + migration 已执行
        let app = test_app().await;

        // When: GET /api/v1/health
        let response = app
            .oneshot(Request::builder().uri("/api/v1/health").body(Body::empty()).unwrap())
            .await
            .unwrap();

        // Then: 200 OK + status="ok" + db_connected=true
        assert_eq!(response.status(), StatusCode::OK);
        let body = hyper::body::to_bytes(response.into_body()).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["success"], true);
        assert_eq!(json["data"]["status"], "ok");
        assert_eq!(json["data"]["db_connected"], true);
    }

    #[tokio::test]
    async fn health_degraded_returns_status_degraded_when_db_unavailable() {
        // Given: 没有 db 的 app（使用独立构造）
        // 或者：pool.close() 后发请求

        // When: GET /api/v1/health

        // Then: 200 OK + status="degraded" + db_connected=false
        // (注意: status code 仍然是 200，不是 503)
    }
}
```

### 1.2 Plugins CRUD + 过滤 + 分页

```rust
// 文件: src-tauri/src/api/plugins.rs（已有 #[cfg(test)] mod tests）
// 骨架增量:

#[cfg(test)]
mod plugins_contract_tests {
    use super::*;

    // ── Fixture ──
    // 复用现有 test_app() → 插入 3 个测试插件（enabled/disabled/incompatible）

    // ── list_plugins ──

    #[tokio::test]
    async fn list_plugins_returns_paginated_response() {
        // Given: 3 个插件
        // When: GET /api/v1/plugins?page=1&page_size=2
        // Then: 200 + data.len()==2 + total==3 + page==1 + page_size==2
    }

    #[tokio::test]
    async fn list_plugins_filters_by_status() {
        // Given: 1 enabled + 1 disabled + 1 incompatible
        // When: GET /api/v1/plugins?status=enabled
        // Then: data.len()==1 + 仅返回 enabled 状态的插件
    }

    #[tokio::test]
    async fn list_plugins_filters_by_search() {
        // Given: plugins named "ComfyUI", "Foo", "Bar"
        // When: GET /api/v1/plugins?search=Comfy
        // Then: data.len()==1 + name contains "Comfy"
    }

    #[tokio::test]
    async fn list_plugins_defaults_to_page_1_page_size_20() {
        // When: GET /api/v1/plugins（无 query params）
        // Then: 返回 page=1 + page_size=20
    }

    // ── get_plugin ──

    #[tokio::test]
    async fn get_plugin_returns_detail_with_manifest_json() {
        // Given: 已注册插件
        // When: GET /api/v1/plugins/:id
        // Then: 200 + data 含 manifest_json 字段 + data_dir 字段
    }

    #[tokio::test]
    async fn get_plugin_returns_404_for_unknown_id() {
        // When: GET /api/v1/plugins/nonexistent
        // Then: 404
    }

    // ── toggle_plugin ──

    #[tokio::test]
    async fn toggle_enable_returns_plugin_info() {
        // Given: disabled plugin
        // When: POST /api/v1/plugins/:id/toggle { "enabled": true }
        // Then: 200 + data.enabled==true + data.status=="enabled"
    }

    #[tokio::test]
    async fn toggle_disable_returns_plugin_info() {
        // Given: enabled plugin
        // When: POST /api/v1/plugins/:id/toggle { "enabled": false }
        // Then: 200 + data.enabled==false
    }

    #[tokio::test]
    async fn toggle_duplicate_enable_returns_409_conflict() {
        // Given: already enabled plugin
        // When: POST /api/v1/plugins/:id/toggle { "enabled": true }
        // Then: 409 Conflict
    }

    // ── get_plugin_dimensions ──

    #[tokio::test]
    async fn dimensions_returns_tag_dimensions_with_preset_values() {
        // Given: plugin with tag_dimensions
        // When: GET /api/v1/plugins/:id/dimensions
        // Then: 200 + data[0].key + data[0].preset_values
    }

    // ── rescan_plugins ──

    #[tokio::test]
    async fn rescan_returns_summary_counts() {
        // When: POST /api/v1/plugins/rescan
        // Then: 200 + data.scanned + data.new + data.updated + data.unchanged + data.failed (all u32)
    }
}
```

### 1.3 SSE 事件流契约

```rust
// 文件: src-tauri/src/api/events.rs（当前无 #[cfg(test)]）

#[cfg(test)]
mod sse_contract_tests {
    use super::*;

    #[tokio::test]
    async fn plugin_events_returns_text_event_stream_content_type() {
        // Given: test app
        // When: GET /api/v1/events/plugin
        // Then: response header Content-Type contains "text/event-stream"
    }

    #[tokio::test]
    async fn plugin_events_stream_contains_event_name() {
        // Given: enabled plugin → broadcast PluginEvent::Enabled
        // When: read first SSE event from stream
        // Then: event name = "plugin:enabled" + data contains plugin_id
    }
}
```

---

## §2 Store 契约测试（前端 — `src/components/00-foundation/__tests__/`）

<!-- ponytail: layoutStore 契约测试待实现 | 触发条件: layoutStore 逻辑变更时补 | 添加日期: 2026-07-25 -->

### 2.1 layoutStore 契约

```typescript
// 文件: src/components/00-foundation/__tests__/layoutStore.contract.test.ts

import { describe, it, expect } from 'vitest';
import { useLayoutStore } from '@shared/stores/layoutStore';

describe('layoutStore — Contract', () => {
  it('默认值: sidebarExpanded=true', () => {
    const state = useLayoutStore.getState();
    expect(state.sidebarExpanded).toBe(true);
  });

  it('默认值: bottomPanelExpanded=true', () => {
    const state = useLayoutStore.getState();
    expect(state.bottomPanelExpanded).toBe(true);
  });

  it('默认值: breakpoint="desktop"', () => {
    const state = useLayoutStore.getState();
    expect(state.breakpoint).toBe('desktop');
  });

  it('toggleSidebar() 反转 sidebarExpanded', () => {
    const before = useLayoutStore.getState().sidebarExpanded;
    useLayoutStore.getState().toggleSidebar();
    expect(useLayoutStore.getState().sidebarExpanded).toBe(!before);
    // cleanup
    useLayoutStore.getState().toggleSidebar();
  });

  it('activateModule(moduleId) 设置 activeModuleId', () => {
    useLayoutStore.getState().activateModule('test-module');
    expect(useLayoutStore.getState().activeModuleId).toBe('test-module');
    // cleanup
    useLayoutStore.getState().activateModule(null as any);
  });

  it('openCommandPalette() 设置 commandPaletteOpen=true', () => {
    useLayoutStore.getState().openCommandPalette();
    expect(useLayoutStore.getState().commandPaletteOpen).toBe(true);
    // cleanup
    useLayoutStore.setState({ commandPaletteOpen: false });
  });

  it('setSidebarWidth() clamp 到 [160, 480]', () => {
    useLayoutStore.getState().setSidebarWidth(100);
    expect(useLayoutStore.getState().sidebarWidth).toBe(160);
    useLayoutStore.getState().setSidebarWidth(500);
    expect(useLayoutStore.getState().sidebarWidth).toBe(480);
  });
});
```

<!-- ponytail: moduleRegistryStore 契约测试待实现 | 触发条件: moduleRegistryStore 逻辑变更时补 | 添加日期: 2026-07-25 -->

### 2.2 moduleRegistryStore 契约

```typescript
// 文件: src/components/00-foundation/__tests__/moduleRegistryStore.contract.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';

const baseModule: ModuleDef = {
  id: 'test',
  name: 'Test',
  icon: 'TestIcon',
  component: () => null,
};

describe('moduleRegistryStore — Contract', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({
      modules: new Map(),
      loading: false,
      error: null,
      sidebarTabs: [],
    });
  });

  it('默认值: loading=false, error=null, sidebarTabs=[]', () => {
    const s = useModuleRegistryStore.getState();
    expect(s.loading).toBe(false);
    expect(s.error).toBeNull();
    expect(s.sidebarTabs).toEqual([]);
  });

  it('registerModule() 添加模块', () => {
    useModuleRegistryStore.getState().registerModule(baseModule);
    expect(useModuleRegistryStore.getState().modules.get('test')).toEqual(baseModule);
  });

  it('registerModule() 同 id 覆盖旧模块', () => {
    useModuleRegistryStore.getState().registerModule(baseModule);
    useModuleRegistryStore.getState().registerModule({ ...baseModule, name: 'Updated' });
    expect(useModuleRegistryStore.getState().modules.get('test')?.name).toBe('Updated');
  });

  it('unregisterModule() 移除模块', () => {
    useModuleRegistryStore.getState().registerModule(baseModule);
    useModuleRegistryStore.getState().unregisterModule('test');
    expect(useModuleRegistryStore.getState().modules.has('test')).toBe(false);
  });

  it('setLoading() 原子更新 loading 状态', () => {
    useModuleRegistryStore.getState().setLoading(true);
    expect(useModuleRegistryStore.getState().loading).toBe(true);
  });

  it('setError() 原子更新 error 状态', () => {
    const err = new Error('test');
    useModuleRegistryStore.getState().setError(err);
    expect(useModuleRegistryStore.getState().error).toBe(err);
  });

  it('reload() 重置 error + 设置 loading=true', () => {
    useModuleRegistryStore.getState().setError(new Error('prev'));
    useModuleRegistryStore.getState().reload();
    const s = useModuleRegistryStore.getState();
    expect(s.error).toBeNull();
    expect(s.loading).toBe(true);
  });
});
```

<!-- ponytail: recentItemsStore 契约测试待实现 | 触发条件: recentItemsStore 逻辑变更时补 | 添加日期: 2026-07-25 -->

### 2.3 recentItemsStore 契约

```typescript
// 文件: src/components/00-foundation/__tests__/recentItemsStore.contract.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { useRecentItemsStore } from '@shared/stores/recentItemsStore';

const baseItem: RecentItem = {
  id: '1',
  name: 'test.png',
  path: '/a/test.png',
  type: 'asset',
  accessedAt: '2026-07-23T00:00:00Z',
};

describe('recentItemsStore — Contract', () => {
  beforeEach(() => {
    useRecentItemsStore.getState().clearAll();
  });

  it('默认值: items=[], isLoading=false, error=null', () => {
    const s = useRecentItemsStore.getState();
    expect(s.items).toEqual([]);
    expect(s.isLoading).toBe(false);
    expect(s.error).toBeNull();
  });

  it('addItem() 头部追加', () => {
    useRecentItemsStore.getState().addItem(baseItem);
    expect(useRecentItemsStore.getState().items[0].id).toBe('1');
  });

  it('addItem() 同 id 去重（移除旧条目后头部插入）', () => {
    useRecentItemsStore.getState().addItem(baseItem);
    useRecentItemsStore.getState().addItem({ ...baseItem, name: 'updated.png' });
    const items = useRecentItemsStore.getState().items;
    expect(items.length).toBe(1);
    expect(items[0].name).toBe('updated.png');
  });

  it('clearAll() 清空全部', () => {
    useRecentItemsStore.getState().addItem(baseItem);
    useRecentItemsStore.getState().clearAll();
    expect(useRecentItemsStore.getState().items).toEqual([]);
    expect(useRecentItemsStore.getState().isLoading).toBe(false);
    expect(useRecentItemsStore.getState().error).toBeNull();
  });

  it('fetchRecent() 设置 isLoading=true → 返回后 isLoading=false', async () => {
    const promise = useRecentItemsStore.getState().fetchRecent();
    expect(useRecentItemsStore.getState().isLoading).toBe(true);
    await promise;
    expect(useRecentItemsStore.getState().isLoading).toBe(false);
  });
});
```

---

## §3 组件 Props Contract 测试

已存在于 `src/components/00-foundation/__tests__/contract.test.tsx`（F.11），覆盖所有 00-foundation 组件 **合法 Props 不抛异常** 的 smoke test。不再重复。

如需补充：
- `QuickStartTips`（无 Props 组件）→ smoke render（无 prop 注入）
- `WelcomeContent` 各种分支状态（loading/error/normal）

参见 `../../contracts/` 无对应文件（组件 Props 契约测试属于模块级，项目级仅定义 Store 变更契约）。

---

## §4 契约测试运行指令

```bash
# Rust 后端（API 端点契约）
cargo test --package AIGCMediaDesktop -- api::health
cargo test --package AIGCMediaDesktop -- api::plugins
cargo test --package AIGCMediaDesktop -- api::events

# 前端（Store + Component Props 契约）
npx vitest run src/components/00-foundation/__tests__/contract.test.tsx
npx vitest run src/components/00-foundation/__tests__/layoutStore.contract.test.ts
npx vitest run src/components/00-foundation/__tests__/moduleRegistryStore.contract.test.ts
npx vitest run src/components/00-foundation/__tests__/recentItemsStore.contract.test.ts
```
