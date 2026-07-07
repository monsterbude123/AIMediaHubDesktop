# C6: Cold Storage（冷热库归档 + 磁盘空间管理）

> **Workbench 映射**: Dialog — 工具栏 [磁盘使用] / 详情 [归档] / 列表 [批量归档] 触发
> **Capability**: 模型文件冷热库归档/恢复 + 磁盘空间可视化 + 软标记归档 + 批量归档
> **来源**: [design.md §2.4](../design.md#24-冷热分层coldhot-stratification) + [design.md §6.5](../design.md#65-冷热库归档与恢复) + [design.md §9.3](../design.md#93-存储与归档) + [design.md §11 Phase 2 F-14/F-15/F-16](../design.md#phase-2--元数据与组织-3-周)
> **依赖**: c1（storage 字段已迁移）+ c2（扫描已就绪）+ c3（详情页 + 列表有归档入口）+ c4（storage 字段可独立编辑）
> **产出**: `services/archive/` ArchiveService + 4 个 REST 端点 + 磁盘使用 API + 归档对话框 + 磁盘分布饼图

---

## 1. Capability 范围

本 capability 包含：

1. **单模型归档**: `POST /api/v1/models/:id/archive`（移动到冷库 + `storage='cold'` + `is_archived=1`）
2. **单模型恢复**: `POST /api/v1/models/:id/restore`（移动到热库 + `storage='hot'` + `is_archived=0`）
3. **批量归档**: `POST /api/v1/models/archive { ids: [...] }`（多选一键归档）
4. **磁盘使用 API**: `GET /api/v1/disk-usage`（总大小 + storage × type 二维分布）
5. **软标记归档**: `PATCH /api/v1/models/:id { is_archived: 1 }`（不动文件，仅标记）
6. **同盘 rename**: `tokio::fs::rename(file_path, target_path)`（同盘瞬间完成）
7. **跨盘 copy + delete**: `tokio::fs::copy + remove_file`（跨盘耗时长，带进度推送）
8. **tempfile 失败回滚**: 跨盘 copy 失败时清理已写入的临时文件
9. **孤儿记录清理**: `GET /api/v1/models/orphans` + `POST /api/v1/models/orphans/cleanup`

**不包含**：

- 详情页本身（c3）
- 标签/依赖/能力编辑（c4）
- 智能推荐（c5）
- 在线元数据匹配（c7 Phase 3）

---

## 2. 前置依赖

- **c1**: models.storage 字段 + is_archived 字段已迁移
- **c2**: 扫描已就绪，能识别 file_path 实际位置
- **c3**: 列表 + 详情页有归档/恢复入口
- **c4**: storage 字段可独立编辑（无文件移动）
- **配置**: 用户必须先在系统设置中配置 `model_repo.hot_path` 和 `model_repo.cold_path`

---

## 3. BDD Scenarios

### Scenario 1: 单模型归档（同盘 rename）

```
Given models 表 id=42 (SDXL-1.0-base)，file_path='D:\AIGC\models\hot\SDXL-1.0-base.safetensors'
Given 配置 cold_path='D:\AIGC\models-cold'（同盘 D:）
When  POST /api/v1/models/42/archive
Then  tokio::fs::rename('D:\AIGC\models\hot\SDXL-1.0-base.safetensors', 'D:\AIGC\models-cold\SDXL-1.0-base.safetensors') → 瞬间完成
And   UPDATE models SET storage='cold', is_archived=1, file_path='D:\AIGC\models-cold\SDXL-1.0-base.safetensors' WHERE id=42
And   INSERT INTO scan_history (models_updated=1, ...)
And   publish model:index_changed
And   返回 200 + { archived: true, target_path: 'D:\AIGC\models-cold\SDXL-1.0-base.safetensors' }
```

### Scenario 2: 单模型归档（跨盘 copy + delete）

```
Given models 表 id=42，file_path='D:\AIGC\models\hot\SDXL-1.0-base.safetensors'
Given 配置 cold_path='E:\AIGC\models-cold'（跨盘 D: → E:）
When  POST /api/v1/models/42/archive
Then  1. tokio::fs::create_dir_all('E:\AIGC\models-cold') → 创建目标目录
       2. tokio::fs::copy('D:\AIGC\models\hot\SDXL-1.0-base.safetensors', 'E:\AIGC\models-cold\SDXL-1.0-base.safetensors.tmp') → 流式复制
       3. tokio::fs::rename('...sd-1.0-base.safetensors.tmp', '...sd-1.0-base.safetensors') → 原子改名（同盘 rename 一定是同盘，因为目标文件在 E: 盘）
       4. tokio::fs::remove_file('D:\AIGC\models\hot\SDXL-1.0-base.safetensors') → 删除源文件
       5. UPDATE models SET storage='cold', is_archived=1, file_path='E:\...\SDXL-1.0-base.safetensors' WHERE id=42
And   步骤 2-3 通过 SSE 推送进度（bytes_copied / total_bytes）
And   步骤 2 中途失败 → 清理 .tmp 文件 → 返回 500 + { code: 906001 }
```

### Scenario 3: 单模型恢复

```
Given models 表 id=42，storage='cold', is_archived=1，file_path='D:\AIGC\models-cold\SDXL-1.0-base.safetensors'
When  POST /api/v1/models/42/restore
Then  tokio::fs::rename('D:\...\cold\...', 'D:\...\hot\...') → 移动到热库（同盘）
And   UPDATE models SET storage='hot', is_archived=0, file_path='D:\...\hot\...' WHERE id=42
And   返回 200 + { restored: true, target_path: 'D:\AIGC\models\hot\SDXL-1.0-base.safetensors' }
And   publish model:index_changed
```

### Scenario 4: 批量归档（多选）

```
Given 用户在列表勾选 5 个模型（id=42,43,44,45,46），全部 hot + not archived
When  POST /api/v1/models/archive { ids: [42,43,44,45,46] }
Then  对每个 id 串行执行归档（同盘 rename 或跨盘 copy+delete）
And   返回 200 + { archived_count: 5, failed_count: 0, results: [{ id, status, error? }] }
And   任一失败不影响其他（部分成功 + 错误明细）
And   全部 publish model:index_changed
```

### Scenario 5: 磁盘使用统计

```
Given models 表 100 个 hot + 30 个 cold + 5 个 external，type 分布: 50 checkpoint + 40 lora + 30 vae + 10 tts + 5 llm
When  GET /api/v1/disk-usage
Then  返回 200 + {
        total_bytes: 524288000000,
        total_human: "488 GB",
        by_storage: {
          hot: { count: 100, bytes: 419430400000, human: "390 GB" },
          cold: { count: 30, bytes: 104857600000, human: "97 GB" },
          external: { count: 5, bytes: 5242880000, human: "4.9 GB" }
        },
        by_type: {
          checkpoint: { count: 50, bytes: 419430400000, human: "390 GB" },
          lora: { count: 40, bytes: 4194304000, human: "3.9 GB" },
          vae: { count: 30, bytes: 314572800, human: "300 MB" },
          tts: { count: 10, bytes: 52428800000, human: "48 GB" },
          llm: { count: 5, bytes: 5242880000, human: "4.9 GB" }
        },
        by_storage_and_type: {
          "hot.checkpoint": { count: 45, bytes: 380000000000 },
          "cold.checkpoint": { count: 5, bytes: 39000000000 },
          ...
        }
      }
```

### Scenario 6: 软标记归档（不动文件）

```
Given models 表 id=42，storage='hot', is_archived=0
When  PATCH /api/v1/models/42 { is_archived: 1 }
Then  UPDATE models SET is_archived=1 WHERE id=42 → 软标记
And   file_path 不变 + storage 不变
And   publish model:metadata_updated
And   列表查询 ?archived=true 包含该 model
```

### Scenario 7: 跨盘归档进度推送

```
Given 跨盘归档 10GB 模型文件
When  归档过程中
Then  SSE 推送 progress 事件:
       event: archive_progress
       data: { model_id: 42, bytes_copied: 5368709120, total_bytes: 10737418240, percent: 50.0 }
And   前端进度条实时更新
And   完成后推送 archive_completed
```

### Scenario 8: 跨盘归档失败回滚

```
Given 跨盘归档 10GB 模型到 E: 盘
When  复制到 8GB 时磁盘满（ENOSPC）
Then  1. tokio::fs::copy 返回 Err(Io Error ENOSPC)
      2. catch → tokio::fs::remove_file('E:\...tmp') → 清理临时文件
      3. UPDATE models SET storage='hot', is_archived=0 → 保持原状
      4. 返回 500 + { code: 906001, message: "ENOSPC: 目标盘空间不足" }
And   不动源文件
And   源文件保持完整可读
```

### Scenario 9: 孤儿记录查询

```
Given 10 个 models 记录的 file_path 在文件系统已不存在
When  GET /api/v1/models/orphans
Then  返回 200 + { items: [10 个 model 摘要], total: 10 }
And   items 按 updated_at DESC 排序
And   SQL: SELECT * FROM models WHERE NOT EXISTS (SELECT 1 FROM file_stat WHERE path = file_path)
       OR file_path 在文件系统中不存在（应用层 stat 验证）
```

### Scenario 10: 孤儿记录批量清理

```
Given 用户确认删除 10 个孤儿记录
When  POST /api/v1/models/orphans/cleanup { ids: [...] }
Then  批量 DELETE FROM models WHERE id IN (...) → 硬删除
And   CASCADE 自动清理 capabilities / quality_scores / recommendations / dependencies / model_tags
And   返回 200 + { deleted_count: 10 }
And   publish model:index_changed
```

---

## 4. Invariants

### I1: 同盘 vs 跨盘判定（基于盘符/挂载点）

```
判定同盘:
  - Windows: 提取 file_path 和 target_path 的盘符 (C:, D:, E:)，比较相同
  - Unix: 提取 file_path 和 target_path 的 mount point (stat.st_dev)，比较相同
应用层: util::is_same_disk(source: &Path, target: &Path) -> bool
```

**为什么**: Windows 跨盘 `rename` 会失败（POSIX 语义差异），必须用 `copy + delete`。

### I2: 跨盘归档必须用临时文件

```
跨盘归档流程:
  1. copy(source, target.tmp)  // 写到临时文件
  2. rename(target.tmp, target) // 临时改名为正式名（同盘 rename，原子）
  3. remove_file(source)        // 删除源
失败边界:
  - 步骤 1 失败 → 直接返回 500（无 .tmp 文件遗留）
  - 步骤 2 失败 → 清理 .tmp + 返回 500
  - 步骤 3 失败 → 已成功归档，记录 warning（不阻塞响应）
```

**为什么**: 临时文件 + 原子 rename 保证"目标位置要么有完整文件，要么没有"，不会留下半截文件。

### I3: 归档是单向移动（不是复制）

```
archive 后 file_path 改变为 cold_path 下的新路径
restore 后 file_path 改变为 hot_path 下的新路径
archive 不复制源文件（移动）
restore 不复制冷库文件（移动）
```

**为什么**: 用户的语义期待是"主仓库 vs 冷库"的"不同位置同一文件"。复制会导致双倍磁盘占用反人类。

### I4: 软标记归档（is_archived）与物理归档（storage）独立

```
任意 models 行可处于:
  is_archived=0 + storage='hot'  (活跃)
  is_archived=1 + storage='hot'  (软标记但还在热库)
  is_archived=0 + storage='cold' (冷库但未标记归档——不可能状态)
  is_archived=1 + storage='cold' (物理归档)
仅 4 种合法状态，但前两种都需要支持
```

**为什么**: 用户可"标记为归档但不移动文件"（季节性模型），恢复时无需跨盘移动。

### I5: 归档必须更新 scan_history

```
任意 archive / restore 操作必须:
  1. UPDATE models SET storage=?, is_archived=?, file_path=?
  2. INSERT INTO scan_history (models_updated=1, duration_sec=?, trigger_source='archive')
  3. publish model:index_changed
```

**为什么**: scan_history 排查"我的模型为什么被归档"。

### I6: 批量归档部分失败不影响整体

```
批量归档 N 个 models:
  - 每个独立处理
  - 任一失败记录到 results[].error
  - 返回 200 + { archived_count: K, failed_count: N-K, results: [...] }
  - 不抛 500
```

**为什么**: 部分成功胜过全部失败，用户可手动处理失败的。

### I7: 跨盘归档进度推送走 SSE

```
跨盘归档的每个模型:
  - 进入 bytes_copied += chunk_size 循环
  - 每 500ms 推送一次 progress 事件
  - 完成时推送 completed 事件
  - 失败时推送 error 事件
订阅端: 前端进度条组件
```

**为什么**: 10GB 跨盘归档可能持续 30s+，无进度会让用户以为卡死。

---

## 5. E2E Scenarios

### E2E-1: 单模型归档完整链路

```
1. 用户在 /models/42 详情页点 [归档到冷库] 按钮
2. 弹确认对话框 "确认归档 SDXL-1.0-base (6.94 GB) 到冷库 D:\AIGC\models-cold？"
3. 用户点 [确认归档]
4. POST /api/v1/models/42/archive
5. UI 显示"正在移动文件..."
6. 后端同盘 rename 瞬间完成（同盘情况）
7. UPDATE models + INSERT scan_history + publish event
8. UI 跳回列表页，该 model 显示灰显 + "冷库"标签
9. 全部通过
```

### E2E-2: 跨盘归档进度推送链路

```
1. 用户勾选 10GB 模型，跨盘归档
2. POST /api/v1/models/42/archive
3. 后端开始 copy，前端订阅 SSE /api/v1/events/archive
4. 每 500ms 推送 progress 事件
5. UI 进度条从 0% 增到 100%（耗时 ~30s）
6. 完成后 UI 跳回列表，该 model 显示冷库标签
7. 全部通过
```

### E2E-3: 批量归档链路

```
1. 用户在列表切换到网格视图，勾选 5 个模型
2. 顶部出现 [批量操作] 工具栏
3. 点 [归档 5 个] → 弹确认对话框 "将归档以下 5 个模型（总 32.5 GB）到冷库"
4. 列表展示 5 行确认
5. 用户点 [开始归档]
6. POST /api/v1/models/archive { ids: [42,43,44,45,46] }
7. 后端串行处理，5 个依次归档
8. 完成后 UI 展示结果：5/5 成功
9. 5 个 model 全部从主列表消失（或灰显）
10. 全部通过
```

### E2E-4: 磁盘使用可视化链路

```
1. 用户在 ModelsPage 顶栏点 [磁盘使用] 按钮
2. 弹磁盘使用面板
3. 顶部总览: 488 GB / 1 TB (49%) 进度条
4. 中部: 3 个 storage 的饼图（hot 78% / cold 20% / external 2%）
5. 底部: 5 个 type 的条形图（checkpoint 78% / lora 1% / vae 0.1% / tts 10% / llm 1%）
6. 右下角: 详细表格 (storage × type 矩阵)
7. 全部通过
```

### E2E-5: 孤儿记录清理链路

```
1. 用户在系统设置看到 "12 个孤立记录" 警告
2. 点 [查看] 跳转到 /models/orphans
3. 列表显示 12 个 file_path 已不存在的 model
4. 用户勾选 10 个（保留 2 个待检查）
5. 点 [清理孤立记录] → 弹确认 "将硬删除 10 个孤立记录（不可恢复）"
6. 用户点 [确认清理]
7. POST /api/v1/models/orphans/cleanup { ids: [...] }
8. 后端硬删除 + CASCADE
9. UI 跳回列表，显示 2 个未清理的孤立记录
10. 全部通过
```

---

## 6. API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/v1/models/:id/archive` | — | `200 { archived, target_path, duration_sec, from_disk, to_disk }` |
| POST | `/api/v1/models/:id/restore` | — | `200 { restored, target_path, duration_sec, from_disk, to_disk }` |
| POST | `/api/v1/models/archive` | `{ ids: [int] }` | `200 { archived_count, failed_count, results: [{ id, status, error? }] }` |
| GET  | `/api/v1/disk-usage` | — | `200 DiskUsageResponse` |
| GET  | `/api/v1/models/orphans` | `?page=&page_size=` | `200 { items: [ModelSummary], total }` |
| POST | `/api/v1/models/orphans/cleanup` | `{ ids: [int] }` | `200 { deleted_count }` |
| GET  | `/api/v1/events/archive` | — | SSE 进度流 |

### 6.1 Archive Response Schema

```json
{
  "archived": true,
  "model_id": 42,
  "target_path": "D:\\AIGC\\models-cold\\SDXL-1.0-base.safetensors",
  "duration_sec": 0.012,
  "from_disk": "D:",
  "to_disk": "D:",
  "cross_disk": false,
  "bytes_moved": 7340032000
}
```

### 6.2 Disk Usage Response Schema

```json
{
  "total_bytes": 524288000000,
  "total_human": "488.28 GB",
  "by_storage": {
    "hot": { "count": 100, "bytes": 419430400000, "human": "390.62 GB" },
    "cold": { "count": 30, "bytes": 104857600000, "human": "97.66 GB" },
    "external": { "count": 5, "bytes": 5242880000, "human": "4.88 GB" }
  },
  "by_type": {
    "checkpoint": { "count": 50, "bytes": 419430400000, "human": "390.62 GB" },
    "lora": { "count": 40, "bytes": 4194304000, "human": "3.91 GB" },
    "vae": { "count": 30, "bytes": 314572800, "human": "300 MB" },
    "tts": { "count": 10, "bytes": 52428800000, "human": "48.83 GB" },
    "llm": { "count": 5, "bytes": 5242880000, "human": "4.88 GB" }
  },
  "by_storage_and_type": {
    "hot.checkpoint": { "count": 45, "bytes": 380000000000 },
    "hot.lora": { "count": 40, "bytes": 4194304000 },
    "cold.checkpoint": { "count": 5, "bytes": 39000000000 },
    "cold.tts": { "count": 10, "bytes": 52428800000 },
    "external.llm": { "count": 5, "bytes": 5242880000 }
  }
}
```

---

## 7. 核心流程（Rust 风格伪代码）

### 7.1 归档主流程

```rust
async fn archive_model(model_id: i64) -> Result<ArchiveResponse, AppError> {
    let model = sqlx::query!("SELECT * FROM models WHERE id = ?", model_id)
        .fetch_one(pool)
        .await?;

    // 1. 已归档检查
    if model.storage == "cold" {
        return Err(AppError::invalid_argument("already archived"));
    }

    // 2. 计算目标路径
    let config = load_model_repo_config()?;
    let target_path = compute_target_path(&model.file_path, &config.cold_path)?;

    // 3. 判定同盘/跨盘
    let same_disk = is_same_disk(&model.file_path, &target_path);
    let start = Instant::now();

    if same_disk {
        // 4a. 同盘 rename（瞬间）
        tokio::fs::rename(&model.file_path, &target_path).await?;
    } else {
        // 4b. 跨盘 copy + delete
        archive_cross_disk(&model.file_path, &target_path).await?;
    }

    let duration = start.elapsed();

    // 5. 更新 DB
    sqlx::query!(
        "UPDATE models SET storage = 'cold', is_archived = 1, file_path = ? WHERE id = ?",
        target_path.to_str().unwrap(),
        model_id
    )
    .execute(pool)
    .await?;

    // 6. 写 scan_history
    sqlx::query!(
        "INSERT INTO scan_history (models_updated, duration_sec, trigger_source) VALUES (1, ?, 'archive')",
        duration.as_secs_f64()
    )
    .execute(pool)
    .await?;

    // 7. publish event
    publish_event("model:index_changed", json!({ "model_id": model_id, "action": "archive" })).await;

    Ok(ArchiveResponse {
        archived: true,
        target_path: target_path.to_string_lossy().to_string(),
        duration_sec: duration.as_secs_f64(),
        from_disk: extract_disk(&model.file_path),
        to_disk: extract_disk(&target_path),
        cross_disk: !same_disk,
        bytes_moved: model.file_size.unwrap_or(0) as i64,
    })
}

async fn archive_cross_disk(source: &Path, target: &Path) -> Result<()> {
    // 1. 创建目标目录
    if let Some(parent) = target.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }

    // 2. 复制到临时文件
    let temp_path = target.with_extension("tmp");
    let bytes_copied = copy_with_progress(source, &temp_path, |copied, total| {
        // SSE progress callback
        publish_event("archive_progress", json!({
            "bytes_copied": copied,
            "total_bytes": total,
            "percent": (copied as f64 / total as f64) * 100.0
        }));
    }).await?;

    // 3. 原子 rename（同盘 rename 一定是同盘，因为 temp 和 target 在同一盘）
    tokio::fs::rename(&temp_path, target).await?;

    // 4. 删除源文件
    if let Err(e) = tokio::fs::remove_file(source).await {
        tracing::warn!(?e, "remove_file failed after successful archive");
    }

    Ok(())
}
```

### 7.2 同盘/跨盘判定

```rust
fn is_same_disk(source: &Path, target: &Path) -> bool {
    #[cfg(windows)]
    {
        // Windows: 比较盘符 (C:, D:, E:)
        let source_drive = source.components()
            .find_map(|c| match c {
                std::path::Component::Prefix(prefix) => {
                    // C:\ 形式
                    Some(prefix.as_os_str().to_string_lossy().to_string())
                }
                _ => None,
            });
        let target_drive = target.components()
            .find_map(|c| match c {
                std::path::Component::Prefix(prefix) => {
                    Some(prefix.as_os_str().to_string_lossy().to_string())
                }
                _ => None,
            });
        source_drive == target_drive
    }

    #[cfg(unix)]
    {
        // Unix: 比较 st_dev (device id)
        let source_dev = std::fs::metadata(source).ok()?.dev();
        let target_dev = std::fs::metadata(target.parent()?).ok()?.dev();
        source_dev == target_dev
    }
}
```

---

## 8. 错误码

| 码 | 场景 |
|----|------|
| 906001 | 跨盘归档失败（ENOSPC / IO 错误 / 权限不足） |
| 906002 | 模型不存在 |
| 906003 | 模型已归档（重复 archive 请求） |
| 906004 | 模型未归档（重复 restore 请求） |
| 906005 | cold_path 未配置 |
| 906006 | hot_path 未配置 |
| 906007 | 跨盘归档超时（>5min） |
| 906008 | 批量归档超过上限（如 ids 超过 1000） |
| 906009 | 孤儿记录清理硬删除前未确认 |

---

## 9. Out of Scope

- **磁盘使用趋势图**（Phase 4 F-35 性能仪表盘）
- **智能冷库建议**（Phase 4 F-30 "30 天未用 → 建议归档"）
- **跨盘归档进度中断恢复**（失败后用户手动重试）
- **网络盘归档**（SMB/NFS 兼容性由 01 资产管理负责）
- **冷库文件加密**（Phase 5+）
- **自动归档策略**（Phase 5+）
- **详情页本身**（c3）

---

## 10. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §2.4 冷热分层 | hot/cold/external 三态 | §1 Capability 范围 + I4 |
| §6.5 归档与恢复 | 同盘 rename / 跨盘 copy+delete | §3 Scenario 1-2 + §7 伪代码 |
| §6.7 孤立记录清理 | 硬删除 + 用户确认 | §3 Scenario 9-10 |
| §9.3 存储归档 API | 4 个端点 | §6 API Contract |
| §9.3 磁盘使用 API | GET /api/v1/disk-usage | §6 + §3 Scenario 5 |
| §11 Phase 2 F-14 | 冷热库归档 | Capability 范围 |
| §11 Phase 2 F-15 | 磁盘空间可视化 | §3 Scenario 5 + 6.2 |
| §11 Phase 2 F-16 | 孤立记录清理 | §3 Scenario 9-10 |
| §12.1 风险 #4 | 跨盘移动 | I2 + I7 + Scenario 8 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 同盘/跨盘归档 + 磁盘使用 + 孤儿清理，10 BDD + 7 Invariants + 5 E2E + 9 错误码 |
