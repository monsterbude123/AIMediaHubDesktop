# API Contracts Patch: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **类型**: [ADDITIVE] 增量 — 对 02-asset-management 的补充  
> **父契约**: [02-asset-management/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md)  
> **阶段**: contract | **日期**: 2026-07-06  
> **质量阈值**: 每个变更 endpoint 至少 1 个 happy path + 1 个 error case contract test 骨架

---

## [ADDITIVE] §3.1 `POST /api/v1/storage-mounts` — 创建挂载点（行为补充）

> 父契约: `02-asset-management/contracts/api-contracts.md` §3.1  
> 请求体 / 响应码 / 错误场景 **全部不变**。仅补充 `is_default` 的默认行为。

### 新增行为规则

| # | 规则 | 说明 |
|---|------|------|
| A1 | 请求体不接受 `is_default` 字段 | 若客户端发送 `is_default: true`，后端**忽略**该字段 |
| A2 | 后端强制 `is_default = 0` | 所有通过 API 创建的挂载点，`is_default` 永远为 `false` |

### 成功响应 (201) — 增量字段

> 响应 JSON 中追加 `is_default: false`

```json
{
  "success": true,
  "data": {
    "id": "uuid-v4",
    "name": "我的图片库",
    "mount_type": "local",
    "base_path": "/home/user/images",
    "enabled": true,
    "scan_interval": 0,
    "last_scanned_at": null,
    "asset_count": 0,
    "is_default": false
  },
  "request_id": "..."
}
```

---

## [ADDITIVE] §3.2 `GET /api/v1/storage-mounts` — 挂载点列表（字段新增）

> 父契约: `02-asset-management/contracts/api-contracts.md` §3.2  
> 响应结构 / 状态码 **不变**。仅响应 data 元素新增字段。

### 成功响应 (200) — 增量字段

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-v4-1",
      "name": "我的图片库",
      "mount_type": "local",
      "base_path": "/home/user/images",
      "enabled": true,
      "scan_interval": 0,
      "last_scanned_at": "2026-07-06T14:30:00",
      "asset_count": 1247,
      "is_default": false
    },
    {
      "id": "uuid-default-1",
      "name": "默认资产目录",
      "mount_type": "local",
      "base_path": "/tmp/assets",
      "enabled": true,
      "scan_interval": 0,
      "last_scanned_at": null,
      "asset_count": 0,
      "is_default": true
    }
  ],
  "request_id": "..."
}
```

> 列表可混合包含 `is_default: true`（默认挂载点）和 `is_default: false`（用户创建）的记录。

---

## [ADDITIVE] §3.3 `GET /api/v1/storage-mounts/:id` — 挂载点详情（字段新增）

> 父契约: `02-asset-management/contracts/api-contracts.md` §3.3  
> 响应中追加 `is_default` 字段，其余不变。

---

## [ADDITIVE] §3.4 `PUT /api/v1/storage-mounts/:id` — 更新挂载点（行为补充）

> 父契约: `02-asset-management/contracts/api-contracts.md` §3.4  
> 请求体 / 响应 / 错误场景 **全部不变**。

### 新增行为规则

| # | 规则 | 说明 |
|---|------|------|
| B1 | 不接受/不修改 `is_default` 字段 | 即使请求体包含 `is_default: true`，后端**忽略**该字段 |
| B2 | 默认挂载点允许编辑 | 名称/路径/启用状态可正常修改（仅禁止删除） |

---

## [ADDITIVE] §3.5 `DELETE /api/v1/storage-mounts/:id` — 删除挂载点（保护规则新增）

> 父契约: `02-asset-management/contracts/api-contracts.md` §3.5  
> **关键变更**: 新增 is_default 保护逻辑。

### 处理流程（增量）

```
1. 查询挂载点（已有）
2. [ADDITIVE] 检查 is_default 字段
   ├── is_default == 1 → 返回 403 "默认挂载点不可删除"（立即返回，不执行删除）
   └── is_default == 0 → 继续已有删除流程（204）
```

### 新增错误场景

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 尝试删除默认挂载点 | **403** | — | `"默认挂载点不可删除"` |

### 403 错误响应

```json
{
  "success": false,
  "error": {
    "message": "默认挂载点不可删除"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

> **设计决策 D7**: 403 复用标准 HTTP 状态码，不引入新错误码。理由见 spec OS7。

### 已有错误场景（不变）

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |

---

## [ADDITIVE] 新行为：启动时 `init_default_mount()`

> 这不是 HTTP API endpoint，而是应用启动时的内部行为。本节约定了其输入/输出/副作用，作为 contract test 的依据。

### 行为契约

| 项目 | 内容 |
|------|------|
| **触发时机** | 应用启动，migration 完成后，HTTP server 启动前 |
| **输入** | `DEFAULT_ASSETS_DIR` env var（`Option<String>`）+ DB 连接池 |
| **输出** | 无返回值（fire-and-forget 初始化） |

### 决策表

| DEFAULT_ASSETS_DIR | 路径存在 | DB 中已有同 base_path 记录 | 行为 |
|--------------------|----------|---------------------------|------|
| `None` / `""` | — | — | 跳过，不创建 |
| `Some(path)` | ❌ 不存在 | — | `warn!` 日志 → 跳过 |
| `Some(path)` | ✅ 存在 | ❌ 不存在 | INSERT: name="默认资产目录", mount_type="local", base_path=path, is_default=1, enabled=1 |
| `Some(path)` | ✅ 存在 | ✅ 存在 | `info!` 日志 "默认挂载点已存在，跳过创建" → 不修改已有记录 |

### 幂等保证

- 使用 `INSERT OR IGNORE` 或先 SELECT 后 INSERT 实现
- 重复启动不会创建重复记录
- 不会覆盖用户手动修改的挂载点属性

---

## [ADDITIVE] 与 spec 的覆盖验证

| BDD 场景 | 涉及端点/行为 |
|----------|-------------|
| Scenario 1: 启动自动创建 | `init_default_mount()` |
| Scenario 2: 重复启动幂等 | `init_default_mount()` |
| Scenario 3: 默认挂载点不可删除（后端） | `DELETE /api/v1/storage-mounts/:id` → 403 |
| Scenario 5: 非默认挂载点正常删除 | `DELETE /api/v1/storage-mounts/:id` → 204 |
| Scenario 6: 路径不存在不阻止启动 | `init_default_mount()` → warn |

---

## [ADDITIVE] Contract Test 骨架

> **质量阈值**: 每个变更 endpoint 至少 1 个 happy path + 1 个 error case。  
> **文件位置**: `src-tauri/tests/storage_mount_api_contract_test.rs`（追加到已有文件）

```rust
// ─── [ADDITIVE] 03-default-asset-mount 增量测试 ─────────────────
// 追加到 src-tauri/tests/storage_mount_api_contract_test.rs

/// ─── DELETE /api/v1/storage-mounts/:id (is_default 保护) ─────

/// [ADDITIVE] 契约: DELETE 默认挂载点 (is_default=1) → 403
#[tokio::test]
#[ignore = "待实现: delete_mount is_default 保护"]
async fn delete_default_mount_returns_403() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置一个 is_default=1 的默认挂载点
    let default_mount_id = test_helpers::seed_default_mount(&app, "/tmp/default-assets").await;

    let response = app
        .delete(&format!("/api/v1/storage-mounts/{}", default_mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::FORBIDDEN);  // 403
    let body: Value = response.json().await;
    assert_eq!(body["success"], false);
    assert!(body["error"]["message"].as_str().unwrap().contains("默认挂载点不可删除"));

    // 验证: 数据库记录未被删除
    let get_resp = app
        .get(&format!("/api/v1/storage-mounts/{}", default_mount_id))
        .send()
        .await;
    assert_eq!(get_resp.status(), StatusCode::OK);
}

/// [ADDITIVE] 契约: DELETE 非默认挂载点 (is_default=0) → 204（已有行为，确认不受影响）
#[tokio::test]
#[ignore = "待实现: delete_mount 非默认挂载点"]
async fn delete_non_default_mount_returns_204() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置一个 is_default=0 的普通挂载点
    let mount_id = test_helpers::seed_mount(&app, "普通挂载", "/tmp/normal-mount").await;

    let response = app
        .delete(&format!("/api/v1/storage-mounts/{}", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);  // 204

    // 验证: 数据库记录已被删除
    let get_resp = app
        .get(&format!("/api/v1/storage-mounts/{}", mount_id))
        .send()
        .await;
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);
}

/// ─── GET /api/v1/storage-mounts (is_default 字段) ──────────

/// [ADDITIVE] 契约: GET /api/v1/storage-mounts → 200 + 返回 is_default 字段
#[tokio::test]
#[ignore = "待实现: list_mounts 返回 is_default"]
async fn list_mounts_includes_is_default_field() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置一个默认挂载点 + 一个普通挂载点
    test_helpers::seed_default_mount(&app, "/tmp/default").await;
    test_helpers::seed_mount(&app, "普通", "/tmp/normal").await;

    let response = app.get("/api/v1/storage-mounts").send().await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    let data = body["data"].as_array().unwrap();

    // 验证: 至少有一条 is_default=true 的记录
    let has_default = data.iter().any(|m| m["is_default"].as_bool() == Some(true));
    assert!(has_default, "列表应包含 is_default=true 的挂载点");

    // 验证: 所有记录都有 is_default 字段
    for mount in data {
        assert!(mount["is_default"].is_boolean(), "每个挂载点应有 is_default 字段");
    }
}

/// ─── POST /api/v1/storage-mounts (is_default 强制为 false) ─

/// [ADDITIVE] 契约: POST /api/v1/storage-mounts → 201 + is_default 始终为 false
#[tokio::test]
#[ignore = "待实现: create_mount is_default 强制 false"]
async fn create_mount_always_returns_is_default_false() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/storage-mounts")
        .json(&json!({
            "name": "测试挂载",
            "mount_type": "local",
            "base_path": "/tmp/test-mount-is-default"
        }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::CREATED);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["is_default"], false, "通过 API 创建的挂载点 is_default 应为 false");
}

/// [ADDITIVE] 契约: POST 请求体含 is_default:true → 忽略该字段，仍返回 false
#[tokio::test]
#[ignore = "待实现: create_mount 忽略请求体中的 is_default"]
async fn create_mount_ignores_is_default_in_request() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/storage-mounts")
        .json(&json!({
            "name": "尝试设为默认",
            "mount_type": "local",
            "base_path": "/tmp/try-set-default",
            "is_default": true
        }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::CREATED);
    let body: Value = response.json().await;
    // 即使请求体发送了 is_default: true，后端应忽略，返回 false
    assert_eq!(body["data"]["is_default"], false,
        "后端应忽略请求体中的 is_default 字段，强制返回 false");
}

/// ─── PUT /api/v1/storage-mounts/:id (is_default 不可修改) ──

/// [ADDITIVE] 契约: PUT 请求体含 is_default:true → 忽略，默认挂载点 is_default 保持 true
#[tokio::test]
#[ignore = "待实现: update_mount 忽略请求体中的 is_default"]
async fn update_mount_ignores_is_default_in_request() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置一个默认挂载点
    let mount_id = test_helpers::seed_default_mount(&app, "/tmp/default-update").await;

    // 尝试通过 PUT 将 is_default 改为 false
    let response = app
        .put(&format!("/api/v1/storage-mounts/{}", mount_id))
        .json(&json!({
            "name": "改名后的默认目录",
            "is_default": false
        }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["name"], "改名后的默认目录");
    // is_default 应保持 true，不受 PUT 请求体影响
    assert_eq!(body["data"]["is_default"], true,
        "PUT 请求不应修改 is_default 字段，默认挂载点应保持 is_default=true");
}

/// ─── init_default_mount 行为契约 ──────────────────────────

/// [ADDITIVE] 契约: 应用启动 + DEFAULT_ASSETS_DIR 已设置 + 路径存在 → 自动创建默认挂载点
#[tokio::test]
#[ignore = "待实现: init_default_mount 自动创建"]
async fn init_default_mount_creates_mount_when_path_exists() {
    // Given: 临时目录作为默认资产目录
    let temp_dir = test_helpers::create_temp_dir();
    std::env::set_var("DEFAULT_ASSETS_DIR", &temp_dir);

    let app = test_helpers::spawn_test_app().await;
    // 启动时已执行 init_default_mount()

    let response = app.get("/api/v1/storage-mounts").send().await;
    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    let data = body["data"].as_array().unwrap();

    // 验证: 存在 base_path 匹配的默认挂载点
    let default_mount = data.iter().find(|m| {
        m["base_path"].as_str() == Some(&temp_dir) && m["is_default"].as_bool() == Some(true)
    });
    assert!(default_mount.is_some(), "应存在 is_default=true 的默认挂载点");
    assert_eq!(default_mount.unwrap()["name"], "默认资产目录");
    assert_eq!(default_mount.unwrap()["mount_type"], "local");
    assert_eq!(default_mount.unwrap()["enabled"], true);

    // Cleanup
    std::env::remove_var("DEFAULT_ASSETS_DIR");
}

/// [ADDITIVE] 契约: DEFAULT_ASSETS_DIR 路径不存在 → 不创建，不阻止启动
#[tokio::test]
#[ignore = "待实现: init_default_mount 路径不存在"]
async fn init_default_mount_skips_when_path_not_exist() {
    std::env::set_var("DEFAULT_ASSETS_DIR", "/nonexistent/path/xyz123");

    // 应用应正常启动（不 panic）
    let app = test_helpers::spawn_test_app().await;

    let response = app.get("/api/v1/storage-mounts").send().await;
    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    let data = body["data"].as_array().unwrap();

    // 验证: 不存在 base_path 为 /nonexistent/path/xyz123 的挂载点
    let ghost_mount = data.iter().find(|m| {
        m["base_path"].as_str() == Some("/nonexistent/path/xyz123")
    });
    assert!(ghost_mount.is_none(), "路径不存在时不应创建默认挂载点");

    std::env::remove_var("DEFAULT_ASSETS_DIR");
}

/// [ADDITIVE] 契约: DEFAULT_ASSETS_DIR 未设置 → 不创建任何默认挂载点
#[tokio::test]
#[ignore = "待实现: init_default_mount 未设置"]
async fn init_default_mount_skips_when_env_not_set() {
    // 确保环境变量未设置
    std::env::remove_var("DEFAULT_ASSETS_DIR");

    let app = test_helpers::spawn_test_app().await;

    let response = app.get("/api/v1/storage-mounts").send().await;
    assert_eq!(response.status(), StatusCode::OK);
    // 应用正常启动，无默认挂载点 — 这是合法状态
}

/// [ADDITIVE] 契约: 重复启动幂等 — 不重复创建默认挂载点
#[tokio::test]
#[ignore = "待实现: init_default_mount 幂等"]
async fn init_default_mount_is_idempotent() {
    let temp_dir = test_helpers::create_temp_dir();
    std::env::set_var("DEFAULT_ASSETS_DIR", &temp_dir);

    // 第一次启动
    let app = test_helpers::spawn_test_app().await;

    // 第二次"启动"（模拟：再次调用 init 逻辑）
    // 在实际测试中通过直接调用 init_default_mount() 或重启 app 验证
    let response = app.get("/api/v1/storage-mounts").send().await;
    let body: Value = response.json().await;
    let default_mounts: Vec<_> = body["data"].as_array().unwrap()
        .iter()
        .filter(|m| m["base_path"].as_str() == Some(&temp_dir))
        .collect();

    // 验证: 只有一条记录（幂等，未重复创建）
    assert_eq!(default_mounts.len(), 1, "重复启动不应创建重复的默认挂载点");

    std::env::remove_var("DEFAULT_ASSETS_DIR");
}
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — StorageMountDetail 追加 is_default + DELETE 403 保护 + init_default_mount 行为契约 + 10 个 contract test 骨架 |
