#!/usr/bin/env python3
"""23-modules-shrink 二次精修: 01-asset 342→≤300"""
import os

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


def safe_read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def safe_write(path, content):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)


def verify_no_bom(path):
    with open(path, 'rb') as f:
        head = f.read(3)
    if head == b'\xef\xbb\xbf':
        raise RuntimeError(f'BOM detected in {path}')
    return head


def count_lines(text):
    if not text:
        return 0
    return text.count('\n') + (0 if text.endswith('\n') else 1)


# ============================================================
# 01-asset: 合并 §3.1 DDL + 合并 §6.3 个 tables
# ============================================================
f1 = os.path.join(BASE, '01-asset-management.md')
c1 = safe_read(f1)
print(f'01 起始行数: {count_lines(c1)}')

# 替换 1: §3.1 三个 DDL 块 → 单行描述
old_3_1 = '''**assets** — 文件资产主表（DDL 权威定义: schema.sql §1）：
```
id (INTEGER PK), file_path, parent_path, file_name, file_size,
file_hash (SHA256), mime_type, file_type (image/video/audio/3d_model/text),
file_ext, created_time, modified_time, last_scanned,
thumbnail_path, is_favorite, technical_meta (JSON),
mount_id (FK→storage_mounts, ON DELETE SET NULL),
created_at, updated_at
```

**aigc_meta** — AIGC 生成参数（1:1 assets，DDL 权威定义: schema.sql §2）：
```
id (INTEGER PK), asset_id (FK→assets, UNIQUE, ON DELETE CASCADE),
source_tool, model_name, model_hash, prompt, negative_prompt,
steps, sampler, cfg_scale, seed, width, height,
workflow_json, raw_parameters, vision_description, extracted_at
```

**storage_mounts** — 存储挂载点（DDL 权威定义: schema.sql §11）：
```
id (TEXT PK), name, mount_type (local/sftp/s3/webdav),
connection_string, credentials_encrypted, base_path,
enabled, scan_interval, last_scanned_at
```
'''
new_3_1 = '''**assets**（DDL 权威: schema.sql §1）: `id PK, file_path, file_name, file_size, file_hash SHA256, mime_type, file_type, thumbnail_path, is_favorite, technical_meta JSON, mount_id FK→storage_mounts ON DELETE SET NULL, created_at, updated_at`

**aigc_meta**（1:1 assets, DDL 权威: schema.sql §2）: `id PK, asset_id FK→assets UNIQUE ON DELETE CASCADE, source_tool, model_name, prompt, negative_prompt, steps, sampler, cfg_scale, seed, width, height, workflow_json, raw_parameters, extracted_at`

**storage_mounts**（DDL 权威: schema.sql §11）: `id TEXT PK, name, mount_type (local/sftp/s3/webdav), connection_string, credentials_encrypted, base_path, enabled, scan_interval, last_scanned_at`
'''
assert old_3_1 in c1, 'old_3_1 not found in 01'
c1 = c1.replace(old_3_1, new_3_1)
print(f'  替换 1 (§3.1 DDL): {count_lines(c1)} 行')

# 替换 2: §6.1 + §6.2 表格 + §6.3 表格 → 合并为 1 个总表
old_6 = '''### 6.1 资产端点（6 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/assets` | `assets::list_assets` | 资产列表（分页+筛选+排序+搜索） |
| GET | `/api/v1/assets/:id` | `assets::get_asset` | 资产详情（含 aigc_meta） |
| DELETE | `/api/v1/assets/:id` | `assets::delete_asset` | 删除资产（CASCADE aigc_meta + 清理缩略图） |
| PATCH | `/api/v1/assets/:id/favorite` | `assets::toggle_favorite` | 切换收藏状态 |
| GET | `/api/v1/assets/stream` | `assets::scan_stream` | SSE 扫描进度流（30s heartbeat） |
| POST | `/api/v1/assets/batch` | `assets::batch_delete` | 批量删除（尽力而为） |

**筛选参数**: `page`, `page_size`(1-100), `file_type`(逗号分隔), `search`(≤200字符, 匹配 file_name+prompt), `favorite_only`, `sort_by`(name/date/size/type 白名单), `sort_order`(asc/desc), `mount_id`

> 注: 缩略图路径直接在资产详情的 `thumbnail_path` 字段返回。

### 6.2 存储挂载端点（5 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/storage-mounts` | `storage_mounts::list_mounts` | 挂载点列表（含 asset_count） |
| POST | `/api/v1/storage-mounts` | `storage_mounts::create_mount` | 创建挂载点（Phase 1 仅 local） |
| GET | `/api/v1/storage-mounts/:id` | `storage_mounts::get_mount` | 挂载点详情 |
| PUT | `/api/v1/storage-mounts/:id` | `storage_mounts::update_mount` | 更新挂载点（部分更新） |
| DELETE | `/api/v1/storage-mounts/:id` | `storage_mounts::delete_mount` | 删除挂载点（FK SET NULL） |

### 6.3 扫描操作端点（2 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| POST | `/api/v1/storage-mounts/:id/scan` | `storage_mounts::trigger_scan` | 触发扫描（返回 202 + scan_id） |
| POST | `/api/v1/storage-mounts/:id/verify` | `storage_mounts::verify_mount` | 验证连接（检查路径可读+文件计数） |

**总计**: 13 个端点（6 assets + 5 storage-mounts + 2 scan），与 contracts 1:1 对齐。'''
new_6 = '''### 6.1 资产端点（6）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/assets` | `list_assets` | 资产列表（分页+筛选+排序+搜索） |
| GET | `/api/v1/assets/:id` | `get_asset` | 资产详情（含 aigc_meta，缩略图通过 `thumbnail_path` 字段返回） |
| DELETE | `/api/v1/assets/:id` | `delete_asset` | 删除资产（CASCADE aigc_meta + 清理缩略图） |
| PATCH | `/api/v1/assets/:id/favorite` | `toggle_favorite` | 切换收藏状态 |
| GET | `/api/v1/assets/stream` | `scan_stream` | SSE 扫描进度流（30s heartbeat） |
| POST | `/api/v1/assets/batch` | `batch_delete` | 批量删除（尽力而为） |

**筛选参数**: `page`, `page_size`(1-100), `file_type`, `search`(≤200字符), `favorite_only`, `sort_by`(name/date/size/type), `sort_order`, `mount_id`

### 6.2 存储挂载端点（5）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/storage-mounts` | `list_mounts` | 挂载点列表（含 asset_count） |
| POST | `/api/v1/storage-mounts` | `create_mount` | 创建挂载点（Phase 1 仅 local） |
| GET | `/api/v1/storage-mounts/:id` | `get_mount` | 挂载点详情 |
| PUT | `/api/v1/storage-mounts/:id` | `update_mount` | 更新挂载点（部分更新） |
| DELETE | `/api/v1/storage-mounts/:id` | `delete_mount` | 删除挂载点（FK SET NULL） |

### 6.3 扫描操作端点（2）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| POST | `/api/v1/storage-mounts/:id/scan` | `trigger_scan` | 触发扫描（返回 202 + scan_id） |
| POST | `/api/v1/storage-mounts/:id/verify` | `verify_mount` | 验证连接（检查路径可读+文件计数） |

**总计**: 13 个端点（6 assets + 5 storage-mounts + 2 scan），与 contracts 1:1 对齐。'''
assert old_6 in c1, 'old_6 not found in 01'
c1 = c1.replace(old_6, new_6)
print(f'  替换 2 (§6 API 合并): {count_lines(c1)} 行')

# 替换 3: §7.1 扫描流程 code block → 简化版
old_7_1 = '''### 7.1 扫描流程

```
POST /api/v1/storage-mounts/:id/scan
  → 校验挂载点存在 + enabled + 无并发扫描
  → 检查 base_path 可读
  → ScannerService.start(mount_id, name, base_path)
  → tokio::spawn 异步执行:
      1. walkdir 遍历文件（过滤: 隐藏文件、SYSTEM_FILES 黑名单、IGNORED_DIRS）
      2. AssetFileType::from_ext() 过滤未知扩展名
      3. 三级跳过: mtime → size → SHA256
      4. MetadataExtractor 提取元数据（PNG AIGC chunk / ffprobe / 文本）
      5. 如果是 Image 类型且含 AIGC chunk → 写入 aigc_meta 表
      6. 生成缩略图 → 保存到 {data_dir}/thumbnails/{hash[:2]}/{hash}.webp
      7. 每 100 文件批量事务（BATCH_SIZE=100）:
         BEGIN → INSERT/UPDATE assets + INSERT aigc_meta → COMMIT
      8. scan_event_tx.send(ScanEvent::Progress(...))  → SSE 推送
  → 完成后：清理孤立记录（DB中有但文件系统已删除）
  → scan_event_tx.send(ScanEvent::Completed(...))
  → 更新 storage_mounts.last_scanned_at

并发控制: active_scans: Arc<Mutex<HashSet<String>>> 确保同挂载点最多 1 个扫描
取消支持: ScannerService 支持 cancel_tx (watch channel)
```'''
new_7_1 = '''### 7.1 扫描流程

```
POST /api/v1/storage-mounts/:id/scan
  → 校验挂载点存在 + enabled + 无并发扫描
  → tokio::spawn 异步执行:
      1. walkdir 遍历（过滤隐藏文件 / SYSTEM_FILES / IGNORED_DIRS）
      2. AssetFileType::from_ext() 过滤未知扩展名
      3. 三级跳过: mtime → size → SHA256
      4. MetadataExtractor 提取元数据（PNG AIGC chunk / ffprobe / 文本）
      5. Image+AIGC chunk → 写入 aigc_meta 表
      6. 缩略图 → {data_dir}/thumbnails/{hash[:2]}/{hash}.webp
      7. BATCH_SIZE=100 批量事务 + SSE Progress 推送
  → 完成后：清理孤立记录 → Completed 事件 → 更新 last_scanned_at

并发控制: active_scans: Arc<Mutex<HashSet<String>>>
取消支持: cancel_tx (watch channel)
```'''
assert old_7_1 in c1, 'old_7_1 not found in 01'
c1 = c1.replace(old_7_1, new_7_1)
print(f'  替换 3 (§7.1 扫描流程): {count_lines(c1)} 行')

# 替换 4: §12.3 原型文件清单 → 单行描述
old_12_3 = '''### 12.3 原型文件清单

模块原型已拆分到 02-asset-management change 下的 `prototypes/` 目录，按 Workbench 框架的不同嵌入位置组织：

| 原型文件 | 嵌入位置 | 功能 | 对应 Capability |
|---------|---------|------|----------------|
| `assets-module-view.md` | WorkbenchArea | 模块主视图（工具栏 + Gallery + 状态） | C5 (Gallery) |
| `sidebar-explorer.md` | Workbench Sidebar「资源」Tab | 挂载点管理 + 扫描触发 | C1 + C2 |
| `sidebar-filter.md` | Workbench Sidebar「筛选」Tab | 类型/收藏/挂载点筛选 | C8 |
| `lightbox.md` | AssetsModuleView 内部 (z-100) | 全屏预览 + MetadataSidebar | C6 |
| `metadata-sidebar.md` | Lightbox 内部 | AIGC 元数据侧边栏 | C6 |
| `gallery.md` | 指针引用 | 已废弃，指向上述 4 个文件 | — |
| `assets-page.md` | 指针引用 | v1 完整页面布局（已废弃） | — |

> **注**: 原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询，不在本项目级文档中硬编码直接相对路径。'''
new_12_3 = '''### 12.3 原型文件清单

模块原型位于 02-asset-management change 的 `prototypes/` 目录，按 Workbench 框架的不同嵌入位置组织：

- **WorkbenchArea**: `assets-module-view.md` — 模块主视图（C5 Gallery）
- **Sidebar「资源」Tab**: `sidebar-explorer.md` — 挂载点管理 + 扫描触发（C1+C2）
- **Sidebar「筛选」Tab**: `sidebar-filter.md` — 类型/收藏/挂载点筛选（C8）
- **Lightbox**: `lightbox.md`（z-100 全屏预览 + MetadataSidebar，C6）+ `metadata-sidebar.md`（AIGC 元数据，C6）
- **已废弃**: `gallery.md`（指针引用）、`assets-page.md`（v1 布局）

> **注**: 原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询。'''
assert old_12_3 in c1, 'old_12_3 not found in 01'
c1 = c1.replace(old_12_3, new_12_3)
print(f'  替换 4 (§12.3 原型): {count_lines(c1)} 行')

# 替换 5: §12.6 响应式条款 → 压缩
old_12_6 = '''## 12.6 响应式 + 紧凑 UI 条款

本模块的响应式行为（xs/sm/md+ 断点、紧凑模式触发条件、响应式契约、移动端降级、触摸支持、验证清单）**全部继承自框架级规范**：

- 详细条款 → `../standards/module-integration.md` §7
- 本模块消费 → `useResponsive()` hook（框架提供）
- 本模块禁止 → 自行处理窗口大小变化 / 自行定义断点表

模块原型 `assets-module-view.md` §10 已删除重复断点表，改为引用框架 §7。'''
new_12_6 = '''## 12.6 响应式 + 紧凑 UI 条款

响应式行为（xs/sm/md+ 断点、紧凑模式、响应式契约、移动端降级、触摸支持、验证清单）**全部继承自框架级规范** → `../standards/module-integration.md` §7。

本模块消费 `useResponsive()` hook（框架提供），禁止自行处理窗口大小变化 / 自行定义断点表。'''
assert old_12_6 in c1, 'old_12_6 not found in 01'
c1 = c1.replace(old_12_6, new_12_6)
print(f'  替换 5 (§12.6 响应式): {count_lines(c1)} 行')

# 写回
safe_write(f1, c1)
verify_no_bom(f1)
final_lines = count_lines(c1)
print(f'01 最终行数: {final_lines}')
assert final_lines <= TARGET, f'01-asset: {final_lines} > {TARGET}'
print('✅ 01-asset 二次精修完成')
