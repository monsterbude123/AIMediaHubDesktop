# checklist.md — 04 模型管理验收清单

> 变更号: 04-model-management | 定义源: define.md + spec.md + contracts/

---

## C1 — 扫描入库

- [ ] 扫描触发：点击 ScanButton → ScannerDialog 打开，输入路径 → POST `/api/v1/models/scan` → SSE 推送进度
- [ ] 扩展名白名单：12 种（.safetensors/.ckpt/.pt/.gguf/.bin/.pth/.onnx/.engine/.mar/.pb/.tflite/.mlmodel），大小写不敏感
- [ ] BLAKE3 主路径：4 路并发 + 50 文件/批 → 100 文件 < 30s
- [ ] SHA256 降级：文件锁/IO 错误/权限不足/30s 超时 → 自动降级；NotFound → 报错不降级；SHA256 也失败 → 跳过
- [ ] DB 增量幂等：`ON CONFLICT(file_path) DO UPDATE` + mtime 判断
- [ ] 后台 enrich：`tokio::spawn` 异步 cm-info.json 嗅探 + known-models 匹配 + capabilities 自动写入(scope=auto)
- [ ] SSE 事件：`model:scan_progress`(scanned/total + current_file) / `model:scan_completed` / `model:scan_failed`
- [ ] scan_history 记录持久化（files_scanned/new/updated/skipped/failed + status）
- [ ] ScannerDialog 5 态完整：default/scanning/completed/empty/error
- [ ] 双列哈希互斥 CHECK 约束生效：blake3_hash 与 sha256_hash 有且仅有一个非 NULL
- [ ] 降级统计：DegradedStats 实时显示降级数量 + 原因

## C2 — 浏览与组织

- [ ] ModelGrid：4 列响应式网格（≥1400px 4 列 / 1024-1399 3 列 / 800-1023 2 列）
- [ ] ModelGrid 5 态：loading(8 skeleton) / empty(引导+CTA) / normal / error(banner+保留旧数据 stale-while-revalidate) / boundary(>1000 虚拟滚动)
- [ ] ModelCard：4:3 缩略图(onError→渐变色占位) / hover overlay + "查看详情" / StatusBadge / 4 项元数据 / checkbox
- [ ] ModelList：表格式列表 + 多列排序表头
- [ ] ViewToggle：grid/list 切换
- [ ] 搜索框：300ms 防抖 + 文件名/标签/能力 LIKE 匹配
- [ ] TypeFilter：下拉筛选（checkpoint/lora/vae/controlnet/upscaler/embedding/other）
- [ ] SortDropdown：name/size/created/rating + asc/desc
- [ ] TypeTree：Sidebar 3 级树（model_type → model_family → file_name）+ 数量 badge + 点击筛选
- [ ] 5 维度标签筛选：type/family/framework/state/quality 均可选
- [ ] ImportDropZone：dashed 边框 + dragOver 高亮 scale(1.02) + 支持格式提示 + 不支持格式红色闪烁 + Toast
- [ ] ImportDropZone 单文件快速扫描：拖入 → 跳过 ScannerDialog → 直接入库

## C3 — 详情与元数据编辑

- [ ] RightPanel 5 区渲染：基础信息 / 评分⭐ / 预览+示例图 / 能力+质量 / 推荐+依赖
- [ ] PreviewImage：大尺寸渲染 + onError → gradient placeholder
- [ ] ExampleGallery：4 张 2×2 网格 + 点击 Lightbox 全屏
- [ ] 评分可交互：⭐ 1-5 hover 预览 + click 提交 + PATCH 持久化
- [ ] 能力标签可编辑：26 种枚举 chip 多选 + scope=user 不覆盖 auto
- [ ] 质量评分可编辑：7 维度 score 0.0-10.0 slider/input
- [ ] 推荐用途可编辑：task description + priority
- [ ] 属性清单：文件名/类型/大小/评分/来源/哈希(前 8 chars + ... tooltip)/路径(truncate+tooltip)/storage
- [ ] VersionSelector：版本 dropdown 切换 → 详情全刷新
- [ ] TagList：标签 badge 列表 + 添加/删除
- [ ] ActionBar：外部链接(CivitAI/HuggingFace)/编辑/删除 按钮

## C4 — 冷热归档

- [ ] 三级存储：hot(SSD) / cold(HDD/NAS) / external(仅记录路径)
- [ ] 同盘 rename：原子操作 < 1s，无 IO 开销
- [ ] 跨盘 copy+delete：tempfile 回滚（copy 失败删除 tempfile，原文件不变）
- [ ] 软标记 is_archived：可独立于 storage 操作（仅标记不移动）
- [ ] ArchiveDialog 4 页：ConfirmPage(同盘/跨盘标识+预计耗时) → ProgressPage(7 步 checklist) → DiskUsagePanel → ErrorPage
- [ ] SSE 进度：`model:archive_progress` 逐模型推送
- [ ] 批量归档：多选 → 部分失败不阻塞成功项
- [ ] 孤儿检测：`GET /api/v1/models/scan/orphans` → 标记 lifecycle_state='unreachable'
- [ ] DiskUsagePanel：4 维度统计（total/by_storage/by_type/by_storage_and_type）+ chart 可视化
- [ ] 错误处理：ENOSPC 显示所需/可用空间 + 权限不足提示 + 文件被占用跳过 + 中断恢复

## C5 — 生态下载与智能推荐

- [ ] root_path 配置：`dirs::data_dir()/AIGCMediaDesktop/models` 默认值 + GET/PUT API 读写 + settings.toml 持久化 + 重启生效
- [ ] SettingsPage `defaultModelDir` 连通后端 API（非纯 React state）
- [ ] 下载委托 03-task-queue：`Capability::ModelDownload` → 复用 Worker/SSE/RetryConfig
- [ ] 下载流程：URL → 创建 aigc_tasks → HTTP Range 流式下载 → 流式 BLAKE3 校验 → INSERT models
- [ ] 下载策略：max_retries=3 + exponential backoff + max_concurrent=2
- [ ] DownloadDialog：URL 自动填充 + BLAKE3 校验开关 + 8 步骤进度 + 3 错误变体 + 实时速率
- [ ] 推荐查询：4 步 JOIN SQL（capabilities OR → quality_scores 过滤 → recommendations LIKE → rating LIMIT 10）
- [ ] 推荐缓存：Moka LRU 100 条 1s TTL + 元数据变更自动清空
- [ ] 推荐面板：自由输入(300ms 防抖) + 26 能力 chip 多选 OR 语义 + Top10 结果
- [ ] 依赖完整性注解：每条推荐结果附带 "已安装:N / 缺失:M"
- [ ] CivitAI 浏览：搜索 + CategoryPills + SortAndPeriod + CivitAICard(正方形缩略图+下载量+评分+标签)
- [ ] HuggingFace 浏览：同 CivitAI 结构
- [ ] API Key 管理：GET/POST/DELETE `/api/v1/models/api-keys` + 加密存储
- [ ] 联网同步：POST `/api/v1/models/:id/sync` 从 CivitAI/HuggingFace 拉取最新元数据

## 横切关注点

- [ ] 11 态 lifecycle_state：DB CHECK 约束 + 所有状态流转可用 + UI 行为驱动（hidden/visible/editable 映射正确）
- [ ] 契约对齐：22 个 API 端点 100% 覆盖 contracts/api-contracts.md §2
- [ ] DTO 对齐：ModelView / ModelType / Storage / LifecycleState / Capability 与 contracts/domain-models §2 一致
- [ ]  双源写入：scope 字段区分 user/auto，自动写入不覆盖用户手动编辑
- [ ] 已知模型：known-models.yaml 70+ 条目 + 启发式匹配（精确哈希 → 文件名+family 模糊）
- [ ] 容量边界：>1000 模型 → 虚拟滚动 / 搜索服务端分页 / 文件名 Unicode 正常渲染
- [ ] 资源清理：组件卸载关闭 SSE + AbortController；对话框关闭时任务进行中→确认提示；应用退出→DB 持久化任务
- [ ] 诊断集成：异常通过诊断模块捕获（scan/db/http/sse source），不可吞没
- [ ] 附属文件：.cm-info.json / .preview.{png,jpg,webp} / .yaml 自动关联 3 字段
- [ ] 标签复用：model_tags 关联 04-tag-system tags 表 + category_key='model_tag' INSERT OR IGNORE
