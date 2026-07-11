# C7: AIGC Asset Auto-Registration

> **Capability**: AIGC 任务完成后，产出文件自动扫描入库并关联生成参数
> **依赖**: C2 (Scanner) + C3 (Metadata) + 04-task-queue（事件源）
> **产出**: 事件订阅 + 自动扫描触发逻辑

---

## BDD Scenarios

### Scenario 1: 任务完成后自动入库

```
Given 用户在任务队列提交了一个「文生图」任务
And   任务完成后产出文件写入 /outputs/task_001/gen_001.png
When  任务状态变为 completed → 发射 asset:created 事件
Then  资产管理模块接收事件
And   自动调用 ScannerService.scan_single("/outputs/task_001/gen_001.png")
And   提取 AIGC 元数据（source_tool、model_name、prompt、seed 等来自任务参数）
And   生成缩略图
And   资产出现在 Gallery 中
```

### Scenario 2: 任务参数自动关联 aigc_meta

```
Given 任务参数包含：{ "prompt": "...", "model": "sd_xl", "seed": 123, "steps": 20 }
And   任务完成产出 gen_001.png
When  自动扫描入库
Then  系统直接将任务参数写入 aigc_meta（无需从 PNG chunk 重新解析）
And   aigc_meta.source_tool = 任务来源（如 "comfyui"）
And   aigc_meta.raw_parameters = 任务 params_json
```

### Scenario 3: 任务产出目录批量扫描

```
Given ComfyUI 任务一次产出 5 个文件（3 图片 + 1 视频 + 1 JSON）
When  任务完成
Then  系统扫描整个产出目录
And   3 张图片入库（关联 aigc_meta）
And   1 个视频入库
And   JSON 文件入库为 text 类型（或忽略配置，取决于设置）
```

---

## Invariants

### I1: 事件驱动架构

```
TaskQueue.complete(task)
  → broadcast::Sender.send(AssetCreatedEvent {
       file_paths: Vec<PathBuf>,
       task_params: Option<AigcTaskParams>,
       source: String  // "task:{task_id}"
     })
  → AssetService.handle_asset_created(event)
  → ScannerService.scan_single / scan_batch
```

不采用轮询方式。事件丢失风险通过任务队列的持久化 + 手动触发重新扫描兜底。

### I2: 幂等入库

- 同一文件路径重复扫描 → 基于 file_path + file_hash 去重
- 如果文件已存在且 hash 相同 → 跳过
- 如果文件已存在但 hash 不同 → 更新

### I3: 异步非阻塞

自动扫描在独立 tokio task 中执行，不阻塞任务队列的状态更新和 SSE 通知。

---

## E2E Scenarios

### E2E-1: 完整任务→资产链路

```
1. 提交文生图任务（prompt="test", model="sd_xl"）
2. 任务进入 processing → completed
3. 检查 GET /api/v1/assets → 新资产出现
4. 检查 GET /api/v1/assets/{id} → aigc_meta 含 prompt="test", model="sd_xl"
5. Gallery 自动刷新（或手动刷新）显示新资产
```

### E2E-2: 手动扫描兜底

```
1. 模拟事件丢失场景：手动拷贝文件到挂载目录
2. 手动触发扫描
3. 文件正确入库
```

### E2E-3: 重复事件幂等

```
1. 同一文件被扫描两次（模拟重复事件）
2. 第二次扫描检测到相同 hash → 跳过
3. 数据库只有一条记录
```

---

## Out of Scope

- 实时文件监听自动入库（Phase 2 notify crate）
- 任务产出格式自动检测（依赖任务队列提供 file_paths）
- 产出文件自动分类/打标（标签系统 04/05）

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| UI 影响面 | 仅 Gallery 自动刷新（资产新增/更新提示），复用 C5 紧凑卡片规范 |
| 任务完成通知 | 顶部 Toast，紧凑模式字号 12-14px，单行截断 |
| 入库进度 | 复用 C2 ScanProgressBanner，紧凑模式行高 ≤ 40px |
| 重复事件 | 静默处理，不产生 UI 提示 |

**关联 UI 规范文档**:
- Gallery 卡片规范 → [prototypes/gallery.md](../../../prototypes/gallery.md) §2
- ScanProgressBanner → 见 C2 UI 规范

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 3 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节（影响面仅为 Gallery 自动刷新） |
