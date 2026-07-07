# Proposal: 09-model-management

> **日期**: 2026-07-06 | **状态**: Intake → Proposal
> **来源**: `docs/plans/09-model-management-design.md` v1.2.0-final（权威设计稿，APPROVED）
> **基线**: 02-asset-management 已完成；本模块是 v3.0 roadmap 的"本地 AI 模型资产中心"
> **设计稿**: 见同级 [design.md](./design.md)

---

## 1. Why

### 1.1 问题

AIGC 创作者的本地文件系统中散落着数百 GB-TB 级的 AI 模型文件（Checkpoint / LoRA / VAE / TTS / LLM / Embedding / Upscaler / ControlNet / IPAdapter 等），但目前没有任何统一的管理工具能够：

- **不知道有什么**: 散落在 `D:\AIGC\models\hot\`、`E:\AIGC\models-cold\`、SSD/HDD 多盘符，文件命名混乱
- **不知道哪个好**: 主观评分 / 社区共识 / AI 评估分散在 README、Discord、Civitai 评论里
- **不知道能干什么**: 同一模型可同时具备 text_to_image / image_to_image / inpainting 多个能力，需要结构化元数据
- **重复文件占满磁盘**: 多个 LoRA 都基于同一个 SDXL base，导致 base 重复下载；fp16/fp32 变体共存
- **冷模型占坑不删又不舍得**: 季节性模型下架后磁盘被占，但偶尔还想用
- **依赖关系混乱**: 装好 LoRA 跑不出图，因为缺 VAE / 缺 base / 下错 fp16 版本

### 1.2 价值

09 模块是 v3.0 的"本地 AI 模型资产中心"，对标魔搭社区（ModelScope）的本地化体验。**这是与 02-asset-management 平行的兄弟模块**——02 管理"生成结果"（图片/视频/音频），09 管理"模型文件"（生成工具）。两者共同构成 v3.0 的完整资产层。

具体价值：

| 痛点 | 09 模块解决方式 |
|------|---------------|
| 散落多盘符 | 7 张表统一索引，跨盘符关联 |
| 不知道哪个好 | quality_scores 多维评分（7 维度）+ known-models 种子 |
| 不知道能干什么 | capabilities 1:N 结构化标签 + 智能推荐查询 |
| 重复文件 | BLAKE3 主 + SHA256 兼容的互斥双列 + duplicate detector |
| 冷模型占坑 | hot/cold/external 三态冷热分层 + 归档/恢复 |
| 依赖混乱 | dependencies 表 requires / compatible_with / variant_of + 详情页三段展示 |

### 1.3 当前状态

- ✅ DDL：11 张表已存在（01-scaffold-foundation migration）
- ✅ 依赖：04-tag-system 的 `tags` / `tag_categories` / `asset_tags` 表已就绪
- ❌ Rust service 层：无
- ❌ API 端点：无
- ❌ 前端：无 ModelsPage 占位
- ✅ 设计稿 v1.2.0-final approved（用户在 plan 阶段已审批）

---

## 2. What

### 2.1 核心交付物

7 个 Capability，分 3 层：

**后端基础层（Rust）**：
| C# | Capability | 涉及功能 | 产出 |
|----|-----------|---------|------|
| c1 | Data Layer | F-01 | `models` / `capabilities` / `quality_scores` / `recommendations` / `dependencies` / `model_tags` / `scan_history` / `schema_version` 8 张表 DDL + 索引 + CHECK 约束 + 互斥双列 + tags 主表初始化 |
| c2 | Scanner | F-01, F-02 (part) | `services/model_scanner/` — ScannerService + BLAKE3 主 + SHA256 降级 + 三级跳过 + 扫描历史写入 + SSE 进度 |
| c3 | Detail View | F-03~F-05 | `api/models/` — 列表/过滤/搜索/详情/JSON 元数据 |
| c4 | Organization | F-06~F-10, F-12 (含冷热库) | 5 张子表 CRUD + 标签管理 + 依赖图编辑 + 冷热库 storage 字段 |
| c5 | Recommend | F-11 | `services/recommend/` — 多表 JOIN 智能推荐查询 |
| c6 | Cold Storage | F-12 (归档) | `services/archive/` — 同盘 rename / 跨盘 copy+delete + 磁盘空间 API |
| c7 | Ecosystem | F-02 (online), F-13, F-14 | 03-task-queue 扩展 `Capability::ModelDownload` + by-hash 弱化接入 + 下载对话框 API |

**API 层（Rust → Axum）**：
约 18 个 RESTful 端点 + SSE 扫描进度（详见 [design.md §9](./design.md#9-api-设计)）

**前端层（React）**：
| C# | Capability | 涉及功能 | 产出 |
|----|-----------|---------|------|
| c2 | Scan Progress UI | 扫描对话框 | 进度条 + 当前文件 + SSE 实时更新 |
| c3 | List + Detail | 列表 + 详情页 | 网格/列表视图 + 筛选条 + 详情侧边栏 + JSON 查看器 |
| c4 | Tag + Dependency | 标签管理 + 依赖图 | 标签选择器 + 依赖图可视化（力导向） |
| c5 | Recommend Panel | 智能推荐 | "我想要 XXX" 输入框 + Top 10 卡片 |
| c6 | Archive Dialog | 归档对话框 + 磁盘图 | 归档确认 + 进度 + 磁盘分布饼图 |
| c7 | Download Dialog | 下载对话框 | Civitai URL 输入 + 进度 SSE + 完成回填 |

### 2.2 非功能性需求

| 维度 | 目标 |
|------|------|
| 扫描性能 | 1000 模型文件 < 30s（含 BLAKE3 ~1GB/s） |
| BLAKE3 失败降级 | SHA256 兼容路径不阻塞扫描（接受 2-3x 降级耗时） |
| 内存 | 扫描期间 < 500MB（BLAKE3 流式读取） |
| 推荐查询响应 | < 50ms（SQLite 带索引 JOIN） |
| 重复检测 | 启动 1s 内重算，缓存到内存 HashMap |
| 前端渲染 | 虚拟滚动（>500 模型时） |
| DB 写入 | 每 50 模型一批事务 |
| 跨盘归档 | 10GB 文件 < 60s（cp + rm + temp rollback） |
| 共享 DB 兼容 | 与 modelscope-assistant skill 同时启停不冲突（WAL + advisory lock） |

---

## 2.3 Workbench 模块接入（模块接入标准 v1.0 对齐）

> **标准文件**: [module-integration-standard.md](../../10-app-shell/module-integration-standard.md) v1.0
> **对齐日期**: 2026-07-06（回流）

### 2.3.1 ModuleDef 注册定义

```typescript
// 模块注册清单: src/shared/module-registry.tsx
{
  id: 'models',                                                  // kebab-case
  name: '模型管理',                                               // ≤6 字中文
  icon: 'Boxes',                                                 // Lucide PascalCase（备选: Package / Cpu）
  order: 60,                                                     // plugins=50 之后，预留 aigc=70 / comfyui=80
  component: React.lazy(() => import('@/pages/ModelsPage')),     // B 级懒加载
}
```

### 2.3.2 接入等级规划

| 阶段 | 目标等级 | 条件 |
|------|:------:|------|
| **Phase 1**（当前 change） | **B 级** | `component` = ModelsPage 有意义（核心视图已实现），Sidebar/RightPanel 待补充 |
| **Phase 3**（增强） | **B → A** | 添加 `sidebarTabs` (≥1) + `rightPanelComponent` |

### 2.3.3 Workbench 布局映射表

将 7 个 capability 的 UI 映射到 Workbench 框架槽位：

| Capability | Workbench 槽位 | 具体映射 |
|-----------|---------------|---------|
| c1/data-layer | **N/A** | 纯数据层，无 UI 组件 |
| c2/scanner | **Dialog**（toolbar 触发） | `scanner-progress` → ModelsPage 顶栏 [扫描] 按钮 |
| c3/detail-view | **TabPane 主体 + rightPanelComponent** | `model-list` → ModelsPage 主体; `model-detail` → rightPanelComponent |
| c4/organization | **rightPanel Tab 内部 + Dialog** | `tag-management` / `dependency-graph` → 详情 5 个 Tab 内部；CRUD 操作通过 Dialog 子组件 |
| c5/recommend | **Dialog**（toolbar 触发） | `recommendation-panel` → ModelsPage 顶栏 [智能推荐] 按钮 |
| c6/cold-storage | **Dialog** | `archive-dialog` → 工具栏 [磁盘使用] / 详情 [归档] / 列表 [批量归档] 触发 |
| c7/ecosystem | **Dialog** | `download-dialog` → 详情依赖缺失 [自动补全] / 列表 [+] 菜单触发 |

### 2.3.4 ActivityBar 图标展示

- 图标：`Boxes`（Lucide）
- Tooltip：`模型管理`（≤6 字，完整展示）

### 2.3.5 sidebarTabs 规划（Phase 3 A 级升级时）

| sidebarTab ID | Label | 图标 | 用途 |
|--------------|-------|------|------|
| `model-explorer` | 模型浏览器 | `FolderSearch` | 树形目录浏览 + 快速筛选 |
| `scan-history` | 扫描历史 | `History` | 扫描记录时间线 |

### 2.3.6 接入验证清单

对齐 [module-integration-standard.md §5](../../10-app-shell/module-integration-standard.md#5-验证清单) 的 9 项验证：

```
[ ] ActivityBar 中出现 Boxes 图标按钮
[ ] WelcomePanel 中出现"模型管理"快捷入口卡片
[ ] 点击图标后 TabPane 正确渲染 ModelsPage
[ ] ModelsPage 无控制台错误
[ ] sidebarTabs（Phase 3 添加）正确渲染
[ ] rightPanelComponent（model-detail）正确渲染
[ ] TSC 0 errors
[ ] vitest 全部通过
[ ] 切换模块时无状态泄漏（Zustand store 隔离）
```

---

## 3. Capabilities 详情

### 3.1 [ ] c1: Data Layer

- 8 张新表 DDL（models / capabilities / quality_scores / recommendations / dependencies / model_tags / scan_history / schema_version）
- 复用 04-tag-system 的 `tags` / `tag_categories` / `asset_tags` 表（限定 `category_key='model_tag'`）
- `models` 表 hash 互斥双列 + `hash_algorithm` 字段 + CHECK 约束 `((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))`
- 09 启动时 `INSERT OR IGNORE` 注册 `tag_categories.key='model_tag'`
- 9 个 + 5 个二级索引（按 design §4 DDL）
- schema_version 初始 INSERT v1
- migration 文件追加到 `docs/contracts/schema.sql`

### 3.2 [ ] c2: Scanner

- 扫描 user 配置的 `hot_path` / `cold_path`
- 扩展名白名单：`.safetensors` / `.ckpt` / `.pt` / `.gguf` / `.bin` / `.pth`
- 三级跳过：mtime 未变 → size 未变 → hash 优先 BLAKE3 失败降级 SHA256
- 失败边界：BLAKE3 锁/IO/权限/30s 超时 → SHA256；文件不存在 → 报错不降级；SHA256 也失败 → 跳过该文件
- 写 `models` 表 hash 互斥双列 + `hash_algorithm` + `hash_computed_at`
- 写 `scan_history` 一条记录（models_found / models_added / models_removed / duration_sec / trigger_source）
- 触发 orphan check：file_path 实际不存在的记录 → 标记 removed
- SSE 推送 progress（current / total / path）
- 完成后 publish `model:index_changed` 事件

### 3.3 [ ] c3: Detail View

- 列表 API：`GET /api/v1/models?type=&family=&capability=&storage=&framework=&keyword=&favorited=&page=&page_size=&sort_by=&sort_order=`
- 详情 API：`GET /api/v1/models/:id`（含 4 张子表数据 + 依赖图）
- 编辑元数据：`PATCH /api/v1/models/:id`（name / description / rating / capabilities / quality_scores / recommendations）
- 删除：`DELETE /api/v1/models/:id`（软删 + 3s 解锁确认）
- JSON 元数据查看：详情页 raw JSON viewer（折叠展开）

### 3.4 [ ] c4: Organization

- 能力 CRUD：`POST /api/v1/models/:id/capabilities`（新增 capability + confidence）
- 质量评分 CRUD：`POST /api/v1/models/:id/quality-scores`（7 维度）
- 推荐用途 CRUD：`POST /api/v1/models/:id/recommendations`（task + description + priority）
- 依赖图 CRUD：`POST /api/v1/models/:id/dependencies`（depends_on_id + relation_type + is_required）
- 标签管理：`POST /api/v1/models/:id/tags`（限定 `category_key='model_tag'`，复用 04 的 `tags` 主表）
- 反向依赖查询：`GET /api/v1/models/:id/reverse-dependencies`（"哪些模型依赖我"）
- storage 字段编辑：`PATCH /api/v1/models/:id`（`storage` 在 hot/cold/external 间切换；移动文件由 c6 处理）

### 3.5 [ ] c5: Recommend

- 推荐查询：`GET /api/v1/models/recommend?task=...&capability=...&min_overall_score=4.0&min_dimension_scores=image_quality:4.0&storage=hot`
- 4 步 JOIN：capabilities 匹配 → quality_scores 过滤 → recommendations 关键词匹配 → rating DESC 排序
- 附带"已安装依赖 vs 缺失依赖"信息
- 返回 Top 10 + 总数
- 已知 known-models 缺失依赖：返回 `known_models_ref` 引用而非 model_id

### 3.6 [ ] c6: Cold Storage

- 归档：`POST /api/v1/models/:id/archive`（同盘 rename，跨盘 copy+delete，失败回滚）
- 恢复：`POST /api/v1/models/:id/restore`（同上反向）
- 磁盘使用：`GET /api/v1/disk-usage`（总大小 + 各 storage 分布 + 各 model_type 分布）
- 软标记归档：`PATCH /api/v1/models/:id {is_archived: 1}`（不移动文件）
- 批量归档：`POST /api/v1/models/archive {ids: [...]}`（多选一键归档）

### 3.7 [ ] c7: Ecosystem

- 03-task-queue 扩展：`Capability::ModelDownload` variant
- 下载提交：`POST /api/v1/models/civitai/download {civitai_url, expected_blake3, target_path, ...}` → INSERT aigc_tasks (capability='model-download', service_id=NULL)
- Worker 流程：reqwest HTTP Range 流式下载 → 流式 BLAKE3 → 比对 expected_blake3 → 不符则 failed + retry
- 完成后 INSERT models + download previews → publish `model:index_changed`
- 03-task-queue 的 RetryConfig 自动接管（max_retries=3, exponential backoff）
- 在线元数据 by-hash（Phase 3，本 change 仅预留 API 端点 `GET /api/v1/models/civitai/by-hash/:blake3`，实现由 Phase 3 委派）

### 3.8 [ ] 共享 DB 契约（横切 c1-c7）

- 09 启动时 `PRAGMA journal_mode=WAL` + `synchronous=NORMAL` + `busy_timeout=5000`
- 09 与 skill 各自持进程内 advisory lock
- 写入端约定：09 写 models / capabilities / ... / scan_history / schema_version；skill 写 known-models 导入的 quality_scores
- skill 启动时检查 `schema_version` 早于期望版本 → 拒绝启动并提示升级
- CI 双向 contract test（09 端 Rust + skill 端 Python）

---

## 4. Capabilities 一览（可勾选）

> V7 要求 Capabilities 用 `- [ ]` 形式可勾选，每条可验证。

- [ ] c1：8 张表 DDL 与 design v1.2.0-final §4 完全一致
- [ ] c1：models 表 hash 互斥双列 CHECK 约束 `((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))` 强制生效
- [ ] c1：09 启动时 `INSERT OR IGNORE` 注册 `tag_categories.key='model_tag'`
- [ ] c1：04-tag-system 的 tags 主表作为 09 标签只读消费方，09 写入限定 `category_key='model_tag'`
- [ ] c1：schema_version 表 v1 初始 INSERT + 后续版本递增协议
- [ ] c2：扫描支持扩展名白名单（.safetensors/.ckpt/.pt/.gguf/.bin/.pth）
- [ ] c2：三级跳过策略（mtime → size → hash），仅变更文件触发 hash
- [ ] c2：hash 优先 BLAKE3，失败时降级 SHA256，hash_algorithm 字段指明当前算法
- [ ] c2：扫描完成后写 scan_history 记录 + 触发 orphan check
- [ ] c2：SSE 推送扫描进度（current / total / path）
- [ ] c3：列表 API 支持 9 个 query 维度（type/family/capability/storage/framework/keyword/favorited/page/page_size/sort_by/sort_order）
- [ ] c3：详情 API 返回 4 张子表数据（capabilities/quality_scores/recommendations/dependencies）
- [ ] c3：JSON 元数据查看器在详情页可折叠展开
- [ ] c4：capabilities / quality_scores / recommendations / dependencies / model_tags 5 张子表 CRUD 全部可写
- [ ] c4：依赖图反向查询（"哪些模型依赖我"）
- [ ] c4：标签写入限定 `category_key='model_tag'`，删除只动 `category_key='model_tag' AND scope='user'` 的标签
- [ ] c5：推荐查询 4 步 JOIN 性能 < 50ms
- [ ] c5：推荐返回 Top 10 + 已安装/缺失依赖信息
- [ ] c6：归档支持同盘 rename + 跨盘 copy+delete + temp rollback
- [ ] c6：磁盘使用 API 返回 storage × type 二维分布
- [ ] c6：软标记归档（is_archived=1）与物理归档（storage='cold'）可独立
- [ ] c7：03-task-queue 扩展 `Capability::ModelDownload` variant，service_id=NULL
- [ ] c7：下载走 reqwest HTTP Range 流式 + 流式 BLAKE3 + expected_blake3 校验
- [ ] c7：下载完成后自动 INSERT models + previews + publish model:index_changed
- [ ] 横切：09 启动时 PRAGMA WAL + busy_timeout=5000 + FK ON
- [ ] 横切：09 与 skill 写 DB 互不冲突（advisory lock）
- [ ] 横切：CI 双向 contract test 强制 schema_version 对齐

> 总计：**27 条可勾选 Capabilities**

---

## 5. Non-Goals（明确不做）

| 排除项 | 原因 | 处理 |
|--------|------|------|
| 模型推理执行 | 09 是"管理"，非"使用"；推理由 06-aigc-capabilities / 07-comfyui-integration 负责 | 09 仅暴露模型选择 API |
| 模型训练 / 微调 | Phase 5+ 评估 | 09 不提供 trainer 集成 |
| 自实现 HTTP Range 下载引擎 | 03-task-queue 已提供 reqwest 客户端 | 09 复用 `Capability::ModelDownload` |
| Civitai / HuggingFace 在线搜索主流程 | by-hash 命中率 < 30%，弱化为 Phase 3 | Phase 1 仅 by-hash 单点匹配 |
| 付费模型市场 / 云端模型交易 | 非产品定位 | 09 不持有支付/订单系统 |
| 持有 AI Provider API Key | 09 完全脱离 02-ai-services | 09 不消费 02 任何端点 |
| 写 `.civitai.json` / `.cm-info.json` 派生文件 | 与 v1 设计断绝，元数据完全落 DB | 09 不创建派生文件 |
| 维护 `known-models.yaml` | skill 是权威维护方 | 09 只读消费 |
| 多 skill 共享 schema_version 拆分 | 当前 1 个全局 schema_version 足够 | Phase 5+ 再拆分 |
| 网络盘（SMB/NFS）DB 存储 | WAL 模式可能损坏 | DB_PATH 仅支持本地盘 |
| Phase 3/4 的 26 项功能 | 见 design v1.2.0-final §11 Phase 3/4 | 本 change 仅做 Phase 1 + 2 |

---

## 6. 依赖项

### 6.1 复用现有模块

| 模块 | 复用方式 | 体现 capability |
|------|---------|----------------|
| **04-tag-system** | 共享 `tags` / `tag_categories` / `asset_tags` 主表，09 启动时 `INSERT OR IGNORE` 注册 `tag_categories.key='model_tag'` | c1 + c4 |
| **03-task-queue** | 扩展 `Capability::ModelDownload` variant，下载走 aigc_tasks（service_id=NULL），复用 Worker + SSE + RetryConfig | c7 |
| **01-asset-management** | 复用 `Storage` trait 的 `list/get/put/delete/exists/stat` 6 方法 | c2 + c6 |
| **00-plugin-system** | 触发 `plugin_event: model:index_changed` / `model:metadata_updated` / `model:download_progress` | c2 + c4 + c7 |

### 6.2 上游/下游关系

| 关系 | 模块 | 方向 |
|------|------|------|
| 上游 | 02-asset-management（无依赖，平行模块） | 09 不读 assets 表 |
| 下游 | 07-comfyui-integration | 07 消费 09 的 `GET /api/v1/models?capability=...` + 依赖图 API |
| 下游 | modelscope-assistant skill | 共享 DB + known-models.yaml 维护方 |

### 6.3 未来对齐

- **modelscope-assistant skill** 未来 v1 实现需按 [design.md §10.7](./design.md#107-cli-命令对齐skill-必须实现) 11 个 CLI 命令对齐
- 09 端是 schema 权威方，skill 端是消费对齐方
- CI 双向 contract test 强制对齐（[design.md §10.9](./design.md#109-测试与契约验证)）

---

## 7. 风险 & 缓解

| # | 风险 | 影响 | 缓解 |
|---|------|------|------|
| 1 | 09 与 skill 对齐进度 | skill 端落后 → CI 双向 contract test 失败 | 09 端先定 schema + 启动模板，skill 端按 09 CLI 契约实现 |
| 2 | 04 tags 主表合并兼容性 | 04 模块未升级支持 `tag_categories` 维度表 → 09 启动失败 | 09 启动时 `SELECT name FROM sqlite_master` 检查 tags / tag_categories / asset_tags 三张表是否存在，缺则提示升级 04 至 v3.0+ |
| 3 | BLAKE3 vs SHA256 互斥双列 | 降级 SHA256 慢 2-3 倍，GB 模型扫描耗时长 | 接受降级耗时；UI 显示当前 hash_algorithm + 降级原因 |
| 4 | 跨盘冷库归档 | Windows 跨盘 rename 失败；10GB+ 跨盘移动 > 30s | 同盘 rename / 跨盘 copy+delete + tempfile rollback；UI 显示进度 |
| 5 | known-models 种子维护 | skill 端不及时 → 推荐质量下降 | 09 不主动建库，依赖 skill；09 启动时检查文件变化 |
| 6 | 依赖图启发式误判 | fp16/fp32 误识别为不同 base | 提供"删除该依赖"快捷操作；用户可人工校准 |
| 7 | Schema 升级对 skill 破坏 | 删字段/改字段名 → skill 崩溃 | 禁止破坏性变更（仅加字段/加表/加索引允许） |
| 8 | 在线元数据 by-hash API 稳定性 | Phase 3 接入，命中率 < 30% | Phase 1 不依赖；Phase 3 加 fallback 到手动匹配 |
| 9 | SQLite WAL 网络盘风险 | DB_PATH 配置到网络盘 → WAL 损坏 | 启动时检测 DB_PATH 所在盘符，提示风险并拒绝 |
| 10 | 03-task-queue 集成时序 | 09 + 07 同时在制品，集成时序耦合 | plan 阶段排期，contract 阶段先于 07；09 暴露稳定 API 后 07 集成 |

---

## 8. 时间估算

| 层级 | 内容 | 预估 |
|------|------|------|
| 后端基础 | c1 Data Layer + c2 Scanner + c3 Detail View + c4 Organization + c5 Recommend + c6 Cold Storage + c7 Ecosystem | 8-10 天 |
| 03-task-queue 扩展 | Capability::ModelDownload + Worker handler | 1-2 天（由 03 团队负责） |
| 04 兼容性检查 | 启动时 tag_categories 检查 + INSERT OR IGNORE | 0.5 天 |
| API 层 | 18 个 REST 端点 + SSE 扫描进度 + ModelDownload SSE | 1-2 天 |
| 前端 | 6 个 prototype 实现（c2 scan progress + c3 list/detail + c4 tag/dep + c5 recommend + c6 archive + c7 download） | 3-4 天 |
| 共享 DB 契约 | PRAGMA + advisory lock + schema_version 协议 + 双向 contract test | 1 天 |
| **总计** | | **14-19 天**（按 4 阶段可拆 Phase 1: 6-8 天 / Phase 2: 4-6 天 / Phase 3: 4-5 天） |

---

## 9. Out of Scope（V7 强制段）

> 本 change **明确排除**以下范围，避免 scope 蔓延：

- **模型推理执行**（07-comfyui-integration / 06-aigc-capabilities 负责）
- **模型训练 / 微调**（Phase 5+ 再说）
- **HTTP Range 下载引擎**（03-task-queue 负责）
- **Civitai / HuggingFace / ModelScope 在线搜索主流程**（Phase 3 弱化接入）
- **付费模型市场 / 云端模型交易**（非产品定位）
- **AI Provider Key 管理**（02-ai-services 负责；09 完全脱离）
- **派生文件机制**（.civitai.json / .cm-info.json 已废止）
- **known-models.yaml 维护**（skill 端负责；09 只读消费）
- **Phase 3/4 共 26 项功能**（详见 design v1.2.0-final §11）
  - 在线元数据 by-hash 实现（F-21）
  - 在线搜索（F-22）
  - 目录结构诊断（F-24）
  - 依赖图可视化力导向图（F-27）
  - 跨平台元数据融合（F-31）
  - 元数据 AI 自动评估（F-34）
  - 性能仪表盘（F-35）
  - 多用户协作（Phase 5+）
- **网络盘 DB 存储**（WAL 兼容性限制）
- **多 skill 共享 schema_version 拆分**（Phase 5+）

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 与 design v1.2.0-final 对齐，27 条可勾选 Capabilities，11 条 Non-Goals，10 条风险 |
| 2026-07-06 | 回流 — 模块接入标准 v1.0 对齐：新增 §2.3 Workbench 模块接入（ModuleDef/等级规划/布局映射/ActivityBar/sidebarTabs/验证清单） |
