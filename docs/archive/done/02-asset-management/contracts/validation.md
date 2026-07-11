# Validation Rules: 02-asset-management

> **Change**: 02-asset-management | **Capabilities**: C1–C10  
> **阶段**: contract | **日期**: 2026-07-06  
> **最后更新**: 2026-07-08（对齐 Workbench 框架 + 新原型 v3）  
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md)  
> **执行层**: Rust Axum handler 层 + SQLite CHECK 约束 + 前端表单校验（双保险）  
> **框架约束参考**: [module-integration.md](../../../../standards/module-integration.md) §5 验证清单

---

## 1. 验证策略

```
三层验证防线:

  ┌─────────────────────────────────────┐
  │  Layer 1: 前端表单校验 (React)       │  ← 即时反馈，防抖 300ms
  │  - 必填检查 / 长度限制 / 格式校验     │
  │  - 乐观 UI 更新前本地校验            │
  │  - Sidebar / Lightbox / Gallery 交互约束 │  ← v3 新增
  ├─────────────────────────────────────┤
  │  Layer 2: Axum Handler 校验 (Rust)  │  ← 权威校验，不可绕过
  │  - JSON 反序列化类型校验 (serde)     │
  │  - 业务规则校验 (handler 内)         │
  │  - 返回 422 + 字段级详情             │
  ├─────────────────────────────────────┤
  │  Layer 3: SQLite CHECK 约束         │  ← 最后防线
  │  - file_type CHECK IN               │
  │  - mount_type CHECK IN              │
  │  - FK CASCADE / SET NULL            │
  └─────────────────────────────────────┘
```

---

## 2. 挂载点验证规则

### 2.1 CreateMountRequest

| # | 字段 | 规则 | 错误消息 | 验证层 |
|----|------|------|----------|--------|
| V-M1 | `name` | 非空 | `"name 不能为空"` | L1 + L2 |
| V-M2 | `name` | ≤ 255 字符 | `"name 不能超过 255 字符"` | L1 + L2 |
| V-M3 | `name` | 去除首尾空白后非空 | `"name 不能为空白字符"` | L2 |
| V-M4 | `mount_type` | 必须是 `local`（Phase 1） | `"mount_type 必须是 local/sftp/s3/webdav 之一"` | L1 + L2 |
| V-M5 | `mount_type` | Phase 1 仅接受 `"local"` | `"Phase 1 仅支持 local 挂载类型"` | L2 |
| V-M6 | `base_path` | 非空 | `"base_path 不能为空"` | L1 + L2 |
| V-M7 | `base_path` | 必须是绝对路径（Unix: `/` 开头，Windows: 盘符或 `\\` 开头） | `"base_path 必须是绝对路径"` | L2 |
| V-M8 | `base_path` | 同 mount_type 下不可重复 | `"该路径已被挂载点 '{name}' 使用"` | L2 |
| V-M9 | `base_path` | 路径规范化后比较（去除末尾 `/` 和 `\`） | — | L2 |

### 2.2 UpdateMountRequest

| # | 字段 | 规则 | 错误消息 |
|----|------|------|----------|
| V-MU1 | `name` | 如果提供：非空，≤ 255 | 同 V-M1/V-M2 |
| V-MU2 | `base_path` | 如果提供：非空，绝对路径，不重复 | 同 V-M6/V-M7/V-M8 |
| V-MU3 | `enabled` | 如果提供：布尔值 | serde 自动校验 |
| V-MU4 | `scan_interval` | 如果提供：≥ 0 | `"scan_interval 必须 ≥ 0"` |

### 2.3 删除挂载点

| # | 规则 | 说明 |
|----|------|------|
| V-MD1 | 挂载点必须存在 | 返回 404 (101007) |
| V-MD2 | 关联 assets 的 mount_id 被 SET NULL | FK ON DELETE SET NULL |
| V-MD3 | 不删除关联资产 | 核心设计原则 |

**执行顺序**:

```
delete_mount handler:
  1. SELECT id FROM storage_mounts WHERE id = ?
  2. if row is None → 404 (101007) "Storage mount not found: {id}"
  3. DELETE FROM storage_mounts WHERE id = ?  (FK ON DELETE SET NULL → assets.mount_id)
  4. emit mount:deleted event
  5. → 204
```

---

## 3. 扫描触发验证规则

| # | 规则 | 错误码 | 错误消息 |
|----|------|--------|----------|
| V-S1 | 挂载点必须存在 | 101007 | `"Storage mount not found: {id}"` |
| V-S2 | `enabled` 必须为 `true` | — | `"挂载点未启用"` |
| V-S3 | 当前无进行中的扫描任务 | 101005 | `"扫描任务已在进行中"` |
| V-S4 | `base_path` 必须可读（扫描启动时检查） | 101006 | `"挂载点不可访问: {reason}"` |
| V-S5 | 扫描过程中单个文件不可读 → 跳过该文件，记录 warning | — | 非致命，继续处理 |

### 3.1 扫描停止验证规则 (v3 新增)

| # | 规则 | 错误码 | 错误消息 |
|----|------|--------|----------|
| V-SS1 | 挂载点必须存在 | 101007 | `"Storage mount not found: {id}"` |
| V-SS2 | 必须有进行中的扫描任务 | — | `"没有进行中的扫描任务"` |
| V-SS3 | 停止请求幂等：重复调用返回相同结果 | — | 不报错 |

---

## 4. 文件类型检测规则

### 4.1 扩展名 → AssetFileType 映射

```rust
// 权威映射表（唯一来源）
// 参见 domain-models.md §5.1 AssetFileType::from_ext()

| 类型 | 扩展名 |
|------|--------|
| image | .png .jpg .jpeg .gif .webp .bmp .tiff .avif |
| video | .mp4 .mov .webm .avi .mkv .m4v |
| audio | .mp3 .wav .flac .aac .ogg .m4a .wma |
| 3d_model | .glb .gltf .fbx .obj .blend .stl .usd .usdz |
| text | .txt .json .yaml .yml .csv .md .log .xml .toml |
```

### 4.2 检测规则

| # | 规则 | 说明 |
|----|------|------|
| V-FT1 | 扩展名不区分大小写 | `.PNG` → `image` |
| V-FT2 | 无扩展名或未知扩展名 → **跳过** | 不入库，不报错 |
| V-FT3 | 扩展名映射到 `image` 但文件头损坏 → 仍按 `image` 入库 | 元数据提取失败不影响入库 |
| V-FT4 | 隐藏文件（`.` 开头）→ **跳过** | 避免扫描 `.DS_Store`、`Thumbs.db` 等 |
| V-FT5 | 系统文件（`Thumbs.db`, `desktop.ini`, `.git/` 内文件）→ **跳过** | 硬编码黑名单 |

### 4.3 前端类型筛选图标映射 (v3 新增)

> 原型 `sidebar-filter.md` 定义的类型筛选值与 Lucide 图标映射：

| 筛选值 | Lucide 图标 | DB file_type | 说明 |
|--------|-----------|-------------|------|
| `image` | `Image` | `image` | 图片 |
| `video` | `Video` | `video` | 视频 |
| `audio` | `Music` | `audio` | 音频 |
| `document` | `FileText` | `text` | 文档（注意筛选值与 DB 值不同） |
| `3d` | `Box` | `3d_model` | 3D 模型（注意筛选值与 DB 值不同） |

> **前端转换**: `sidebar-filter.md` 中使用 `document` / `3d` 作为筛选值，API 调用时转换为 DB 值 `text` / `3d_model`。

---

## 5. 批量操作验证规则

### 5.1 BatchDeleteRequest

| # | 规则 | 错误消息 | 验证层 |
|----|------|----------|--------|
| V-B1 | `ids` 字段必须存在 | `"ids 不能为空"` | L2 |
| V-B2 | `ids` 非空数组（长度 ≥ 1） | `"ids 至少需要一个 ID"` | L2 |
| V-B3 | `ids` 元素必须是正整数 | `"ids 包含无效的 ID"` | L2 |
| V-B4 | 单个 ID 不存在 → 记录到 `failed` 列表，不阻塞其他 | — | L2 |
| V-B5 | 全部 ID 不存在 → 返回 `deleted: 0, failed: [...]`（HTTP 200） | — | L2 |

### 5.2 前端多选模式 (v3 更新：BatchToolbar)

| # | 规则 | 说明 |
|----|------|------|
| V-BF1 | 未选中任何资产时，BatchToolbar 按钮 disabled | UI 层防护 |
| V-BF2 | 最多选中 500 个资产（单次批量上限） | 防止超长请求 |
| V-BF3 | 确认对话框必须用户显式确认 | 防止误操作 |
| V-BF4 | 点击非卡片区域或 Esc 键 → 退出批量选择模式 | BatchToolbar 关闭 |
| V-BF5 | 批量选择模式下，Lightbox 双击打开禁用 | 防止操作冲突 |

---

## 6. 分页参数验证规则

| # | 规则 | 默认值 | 错误消息 |
|----|------|--------|----------|
| V-P1 | `page` ≥ 1 | `1` | `"page 必须 ≥ 1"` |
| V-P2 | `page_size` ∈ [1, 100] | `50` | `"page_size 必须在 1-100 之间"` |
| V-P3 | `page` 超过实际最大页数 → 返回空列表 | — | 不报错 |
| V-P4 | `page` / `page_size` 非数字 → 400 | — | `"page 必须是数字"` |

### 6.1 前端触底加载规则 (v3 新增)

> 原型 `assets-module-view.md` 使用 LoadMoreTrigger 触底加载，而非传统分页器。

| # | 规则 | 说明 |
|----|------|------|
| V-LL1 | 首次加载默认 `page=1, page_size=50` | 同 API 默认值 |
| V-LL2 | LoadMoreTrigger 触底时 `page += 1`，追加数据 | 不替换已有数据 |
| V-LL3 | `loaded >= total` 时停止触发 | 隐藏 LoadMoreTrigger |
| V-LL4 | 加载失败时显示重试，不清空已有数据 | 错误不破坏已加载数据 |
| V-LL5 | 切换筛选条件时重置 `page=1`，替换数据 | 筛选变更 = 全新查询 |

---

## 7. 排序字段白名单

| # | 有效值 | 对应 SQL ORDER BY | 默认 |
|----|--------|-------------------|------|
| V-SO1 | `name` | `file_name` | — |
| V-SO2 | `date` | `modified_time` | ✅ (默认) |
| V-SO3 | `size` | `file_size` | — |
| V-SO4 | `type` | `file_type` | — |

| # | 规则 | 错误消息 |
|----|------|----------|
| V-SO5 | `sort_by` 必须是白名单之一 | `"sort_by 必须是 name/date/size/type 之一"` |
| V-SO6 | `sort_order` 必须是 `asc` 或 `desc` | `"sort_order 必须是 asc 或 desc"` |
| V-SO7 | 默认 `sort_by=date&sort_order=desc` | — |

---

## 8. 搜索/筛选参数验证

| # | 规则 | 说明 |
|----|------|------|
| V-SF1 | `search` 字符串 ≤ 200 字符 | 防止超长搜索词 |
| V-SF2 | `search` 包含 SQL 注入风险字符 → 使用参数化查询（LIKE ?） | SQLx 绑定参数，天然防注入 |
| V-SF3 | `file_type` 逗号分隔，每个值必须是有效 AssetFileType | 无效值 → 忽略（不报错） |
| V-SF4 | `favorite_only` 接受 `"true"` / `"1"` → true，其余 → false | 布尔参数宽松解析 |
| V-SF5 | `mount_id` 非空时，验证挂载点是否存在 | 不存在 → 返回空列表（不报错） |

### 8.1 Sidebar Filter Tab 筛选约束 (v3 新增)

| # | 规则 | 说明 |
|----|------|------|
| V-SFT1 | 类型 checkbox 全部取消 → Gallery 显示空结果（非错误） | 0 结果 ≠ 错误状态 |
| V-SFT2 | 类型计数从 API 响应 `total` 按 file_type 分组计算 | 或独立 `/api/v1/assets/stats` 端点（Phase 2） |
| V-SFT3 | 标签筛选 Phase 2 实现，当前显示占位 | `sidebar-filter.md` §3 |
| V-SFT4 | 清除所有筛选 → 重置所有 checkbox + 清除标签选择 | `sidebar-filter.md` §4 |

---

## 9. 收藏操作验证规则

| # | 规则 | 说明 |
|----|------|------|
| V-F1 | `is_favorite` 必须是布尔值 | serde 自动校验 |
| V-F2 | 资产必须存在 | 返回 404 (101001) |
| V-F3 | 乐观更新：前端先更新 UI，请求失败则回滚 | 用户体验优化 |
| V-F4 | Lightbox 快捷键 `F` 切换收藏 → 同时触发 PATCH API + dispatch `asset:favorite_toggled` | v3 新增 |

---

## 10. 数据库级约束

| 表 | 约束 | 类型 |
|----|------|------|
| `assets` | `file_type CHECK IN ('image','video','audio','3d_model','text')` | SQLite CHECK |
| `aigc_meta` | `asset_id UNIQUE REFERENCES assets(id) ON DELETE CASCADE` | UNIQUE + FK |
| `storage_mounts` | `mount_type CHECK IN ('local','sftp','s3','webdav')` | SQLite CHECK |
| `storage_mounts` | `id` 为 TEXT 主键，应用层生成 UUID v4 | 应用层 |
| `assets` | `mount_id REFERENCES storage_mounts(id) ON DELETE SET NULL` | FK |

---

## 11. Workbench 框架集成约束 (v3 新增)

> 资产模块作为 Workbench 框架的 A 级接入模块，需满足以下约束。

### 11.1 ModuleDef 注册校验

| # | 规则 | 来源 |
|----|------|------|
| V-WB1 | `ModuleDef.id` 必须为 `"assets"`（全局唯一） | module-integration.md §2.1 |
| V-WB2 | `ModuleDef.icon` 必须为有效 Lucide 图标 `"FolderOpen"` | module-integration.md §2.2 |
| V-WB3 | `ModuleDef.order` 为 `10` | module-integration.md §2.1 |
| V-WB4 | `ModuleDef.component` 必须使用 `React.lazy(() => import(...))` | module-integration.md §2.3 |
| V-WB5 | `sidebarTabs` 至少 2 个：`explorer` + `filter` | A 级接入要求 |
| V-WB6 | 每个 `SidebarTabDef.component` 必须 `React.lazy` 懒加载 | module-integration.md §2.3 |
| V-WB7 | 模块注册必须在 `src/shared/module-registry.tsx` 中统一进行 | module-integration.md §3 |

### 11.2 Sidebar 交互约束

| # | 规则 | 说明 |
|----|------|------|
| V-SB1 | Sidebar Explorer Tab 首次渲染时懒加载挂载点列表 | 不预加载，避免不必要的 API 调用 |
| V-SB2 | Sidebar Tab 切换时保持状态（不卸载组件） | 使用 `display:none` 而非条件渲染 |
| V-SB3 | Sidebar 折叠时（`sidebarCollapsed=true`），挂载点扫描状态仍通过事件更新 | 不依赖 DOM 可见性 |
| V-SB4 | Sidebar 宽度 260px（框架默认），组件自适应 | 不硬编码宽度 |

### 11.3 Lightbox 约束

| # | 规则 | 说明 |
|----|------|------|
| V-LB1 | Lightbox 打开时 Gallery 不可交互 | 遮罩覆盖 z-[100] |
| V-LB2 | Lightbox 在 AssetsModuleView 内以 `fixed inset-0` 渲染 | 不创建新路由 |
| V-LB3 | 键盘快捷键（← → Esc Space F）仅在 Lightbox 打开时生效 | 防止与 Workbench 快捷键冲突 |
| V-LB4 | Lightbox 关闭后恢复 Gallery 滚动位置 | 用户体验 |
| V-LB5 | Lightbox 打开时，Sidebar / StatusBar 被遮罩覆盖但不可交互 | z-index 层级保证 |

### 11.4 模块生命周期约束

| # | 规则 | 说明 |
|----|------|------|
| V-ML1 | `module:close` 时取消所有进行中的 fetch 请求 | AbortController |
| V-ML2 | `module:close` 时关闭 SSE EventSource 连接 | 防止内存泄漏 |
| V-ML3 | `module:open` 时重新建立 SSE 连接 | 模块再次激活时恢复 |
| V-ML4 | 模块切换时 Gallery 滚动位置可丢失（不持久化） | Phase 1 简化 |

### 11.5 响应式约束

| # | 规则 | 说明 |
|----|------|------|
| V-R1 | 视口 ≥ 1400px → Gallery 5 列 | 原型 assets-module-view.md §10 |
| V-R2 | 视口 ≥ 1200px → Gallery 4 列 | 同上 |
| V-R3 | 视口 ≥ 960px → Gallery 3 列 | 同上 |
| V-R4 | 视口 ≥ 640px → Gallery 2 列 | 同上 |
| V-R5 | 视口 < 640px → Gallery 1 列，Sidebar 收起 | 同上 |

---

## 12. 验证错误响应格式

所有 Layer 2 验证失败返回统一格式：

```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": "name",
      "message": "name 不能为空",
      "type": "validation_error"
    }
  ],
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `details` | `array` | 字段级错误列表（可包含多条） |
| `details[].field` | `string` | 出错的字段名 |
| `details[].message` | `string` | 用户可读的错误描述 |
| `details[].type` | `string` | 错误类型：`"validation_error"` / `"json_syntax_error"` / `"content_type_error"` |

---

## 13. Rust Handler 校验伪代码

```rust
// 示例: create_mount handler 中的校验

async fn create_mount(
    State(state): State<AppState>,
    Json(req): Json<CreateMountRequest>,
) -> Result<ApiResponse<StorageMountDetail>, AppError> {
    // 1. 必填校验
    if req.name.trim().is_empty() {
        return Err(AppError::validation("name", "name 不能为空"));
    }
    if req.name.len() > 255 {
        return Err(AppError::validation("name", "name 不能超过 255 字符"));
    }
    if req.base_path.trim().is_empty() {
        return Err(AppError::validation("base_path", "base_path 不能为空"));
    }

    // 2. 枚举校验
    if !matches!(req.mount_type.as_str(), "local") {
        return Err(AppError::validation("mount_type", "Phase 1 仅支持 local 挂载类型"));
    }

    // 3. 路径格式校验
    if !is_absolute_path(&req.base_path) {
        return Err(AppError::validation("base_path", "base_path 必须是绝对路径"));
    }

    // 4. 重复检测
    let normalized = normalize_path(&req.base_path);
    if mount_exists_by_path(&state.pool, &normalized).await? {
        return Err(AppError::conflict(&format!("该路径已被挂载点使用")));
    }

    // 5. 入库
    let mount = insert_mount(&state.pool, &req).await?;
    Ok(ApiResponse::ok(mount))
}
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 12 类验证规则：挂载点 / 扫描 / 文件类型 / 批量 / 分页 / 排序 / 搜索 / 收藏 / 数据库约束 / 错误响应格式 |
| 2026-07-08 | **v3 对齐**: 新增 §3.1 扫描停止验证规则；新增 §4.3 前端类型筛选图标映射；新增 §6.1 触底加载规则（LoadMoreTrigger）；新增 §8.1 Sidebar Filter Tab 约束；新增 §9 V-F4 Lightbox 快捷键收藏；新增 §11 Workbench 框架集成约束（ModuleDef 注册 / Sidebar 交互 / Lightbox 约束 / 模块生命周期 / 响应式）；更新 §5.2 BatchToolbar 多选模式约束 |
| 2026-07-10 | **[doc-updater 修缮]**: 删除 [ADDITIVE 03] 03 痕迹（V-M10 / V-MU5 / V-MD4 / V-MD5、§10 is_default DB 约束、§10.1 / §10.2 子节）—— 03 行为唯一记录于 03-default-asset-mount patch 文档 |
