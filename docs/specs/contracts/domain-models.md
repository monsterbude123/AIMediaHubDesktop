---
layer: fact
---

# Domain Models — 领域模型

> 权威源：`src/shared/types/` + `src/modules/models/types.ts` + `src/types/diagnostic.ts` + `src/support/feedback.ts`
> 从现有 TypeScript 接口提取，与 Rust 后端 DTO 1:1 对齐。
> 字段命名：TypeScript 端 camelCase，后端 snake_case（serde 自动转换，ModelView 除外）。

---

## §1 Asset — 资产生命周期

### AssetSummary（资产列表卡片）

```typescript
interface AssetSummary {
  id: number;                     // 全局唯一 PK
  file_name: string;              // 文件名
  file_path: string;              // 相对路径（扫描根目录下）
  file_type: AssetFileType;       // 'image' | 'video' | 'audio' | '3d_model' | 'text'
  file_size?: number;             // 字节
  file_hash?: string;             // BLAKE3 hash
  mime_type?: string;             // MIME 类型
  file_ext?: string;              // 扩展名
  thumbnail_path?: string;        // 缩略图路径
  is_favorite: boolean;           // 是否收藏
  technical_meta?: TechnicalMeta; // 技术元数据（宽/高/时长/编解码等）
  mount_id?: string;              // 来源挂载点
}
```

### AssetDetail（资产详情面板）

```typescript
interface AssetDetail extends AssetSummary {
  aigc_meta?: AigcMetaSummary;    // AIGC 元数据（prompt/model/seed 等）
  parent_path?: string;           // 父目录
  created_time?: string;          // 文件创建时间（ISO 8601）
  modified_time?: string;         // 文件修改时间
  last_scanned?: string;          // 最近扫描时间
  created_at: string;             // 库内创建时间
  updated_at: string;             // 库内更新时间
}
```

### TechnicalMeta（技术元数据）

```typescript
interface TechnicalMeta {
  width?: number;         // px
  height?: number;        // px
  duration?: number;      // 秒（音视频）
  codec?: string;         // 编解码器名
  fps?: number;           // 帧率
  sample_rate?: number;   // 采样率（Hz）
  bitrate?: number;       // 比特率
  encoding?: string;      // 文本编码
  line_count?: number;    // 文本行数
  source_tool?: string;   // AIGC 来源工具（ComfyUI/A1111/…）
}
```

### AigcMetaSummary（AIGC 元数据）

```typescript
interface AigcMetaSummary {
  source_tool?: string;        // ComfyUI / Automatic1111 / …
  model_name?: string;         // 生成模型名
  model_hash?: string;         // 模型 hash
  prompt?: string;             // 正向 prompt
  negative_prompt?: string;    // 反向 prompt
  steps?: number;
  sampler?: string;            // 采样器
  cfg_scale?: number;          // CFG scale
  seed?: number;
  width?: number;
  height?: number;
  workflow_json?: string;      // ComfyUI workflow JSON
  raw_parameters?: string;     // 原始参数字符串
  extracted_at?: string;       // 提取时间
}
```

---

## §2 Model / ModelVersion — 模型管理

### ModelView（L7+ 治本 DTO，camelCase）

```typescript
interface ModelView {
  shortId: string;                        // 短 ID（数字字符串）
  displayName: string;                    // 显示名
  typeLabel: string;                      // 模型类型标签（checkpoint/lora/vae/…）
  storageLabel: string;                   // 存储标签（hot/cold/external）
  sizeDisplay: string;                    // 大小显示（"584.3 MB"）
  ratingDisplay: number;                  // 评分显示（0-5）
  rating: number | null;                  // 原始评分
  previewAvailable: boolean;              // 是否有预览图
  previewUrl: string | null;              // 预览图 URL
  tags: TagView[];                        // 标签列表
  capabilities: CapabilityView[];         // 能力列表
  qualityScores: QualityScoreView[];      // 质量评分（7 维度）
  lifecycleLabel: string;                 // 生命周期状态标签
  isFavorite: boolean;
  isArchived: boolean;
  modelFamily: string | null;             // 模型家族
  framework: string | null;               // 框架（PyTorch/SafeTensors/…）
  source: string | null;                  // 来源（huggingface/civitai/modelscope）
  hashPrefix: string | null;              // hash 前缀
  createdAt: string;                      // ISO 8601
  updatedAt: string;
}
```

### 枚举类型

```typescript
type ModelType = 'checkpoint' | 'lora' | 'vae' | 'tts' | 'llm' | 'embedding' | 'upscaler' | 'controlnet' | 'ipadapter';
type Storage = 'hot' | 'cold' | 'external';
type LifecycleState = 'discovered' | 'scanned' | 'identified' | 'favorited' | 'archived' | 'soft_deleted';
type Capability = 'text_to_image' | 'image_to_image' | 'inpainting' | 'outpainting' | 'text_to_video' | 'image_to_video' | 'video_to_video' | 'text_to_audio' | 'text_to_speech' | 'voice_conversion' | 'text_to_3d' | 'image_to_3d' | 'upscaling' | 'controlnet';
type RelationType = 'requires' | 'compatible_with' | 'variant_of';
type QualityDimension = 'realism' | 'aesthetic' | 'detail' | 'coherence' | 'creativity' | 'usefulness' | 'overall';
```

### Scanner 状态机

```typescript
type ScannerState = 'idle' | 'scanning' | 'enriching' | 'completed' | 'error' | 'cancelled' | 'paused';
```

### ScanProgress / ScanSummary / ScanHistoryEntry

```typescript
interface ScanProgress {
  scan_id: string;
  current_file?: string;
  scanned: number;
  total: number;
  speed?: number;           // files/sec
}

interface ScanSummary {
  scan_id: string;
  duration_sec: number;
  models_found: number;
  models_added: number;
  models_updated: number;
  models_removed: number;
  blake3_avg_speed: number;
  scanned?: number;
  skipped?: number;
  errors?: number;
}

interface ScanHistoryEntry {
  scan_id: string;
  started_at?: string;
  completed_at?: string;
  status?: string;
  models_found?: number;
  models_added?: number;
  models_updated?: number;
  models_removed?: number;
  duration_sec?: number;
  root_path?: string;
}
```

---

## §3 GenericTask / TaskKind / TaskStatus — 任务队列

### Task（16 原有 Task，兼容层）

```typescript
type TaskStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

interface Task {
  id: string;
  name: string;
  model: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;          // 0-100
  createdAt: string;         // ISO 8601
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  resultAssetId?: string;    // completed 时填充
  queuePosition?: number;    // pending 时填充
}
```

### GenericTask（21 队列平台 — Discriminated Union）

```typescript
type TaskKind = 'task' | 'model' | 'asset' | 'diagnostic';

interface BaseTask {
  id: string;
  moduleKind: TaskKind;
  status: TaskStatus;
  progress: number;          // 0-100
  name: string;
  createdAt: string;
  priority: TaskPriority;
  errorMessage: string | null;
  startedAt?: string;
  completedAt?: string;
}

type GenericTask =
  | (BaseTask & { moduleKind: 'task';       payload: TaskPayload })
  | (BaseTask & { moduleKind: 'model';      payload: ModelDownloadPayload })
  | (BaseTask & { moduleKind: 'asset';      payload: AssetProcessPayload })
  | (BaseTask & { moduleKind: 'diagnostic'; payload: DiagnosticCollectPayload });
```

### 4 种 Payload

```typescript
interface TaskPayload {
  name: string;
  model: string;
  resultAssetId?: string;
  queuePosition?: number;
}

interface ModelDownloadPayload {
  modelId: string;           // 关联 models.id
  size: number;              // bytes
  downloaded: number;        // bytes
  speed: number;             // bytes/s
  eta: number;               // 秒
  checksum: string | null;
  targetPath: string;
}

interface AssetProcessPayload {
  filePath: string;
  totalBytes: number;
  processedBytes: number;
  chunkIndex: number;
  totalChunks: number;
}

interface DiagnosticCollectPayload {
  issueId: string;
  level: 'info' | 'warning' | 'error';
  source: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';
  contextJson?: string;
}
```

---

## §4 DiagnosticIssue / FeedbackEntry — 诊断

### DiagnosticIssue（诊断问题）

```typescript
type IssueLevel = 'error' | 'warning' | 'info';
type IssueSource = 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';

interface DiagnosticIssue {
  id: string;
  level: IssueLevel;
  source: IssueSource;
  description: string;       // ≤ 200 字符
  timestamp: string;         // ISO 8601
  resolved: boolean;
  code?: number;
  stack?: string;
}
```

### FeedbackIncident（事故记录）

```typescript
interface FeedbackIncident {
  timestamp: string;         // ISO 8601
  level: 'error' | 'warning' | 'info';
  source: 'api' | 'react' | 'unhandledrejection' | 'manual';
  method?: string;           // HTTP 方法
  url?: string;
  status?: number;           // HTTP 状态码
  code?: number;             // 后端错误码
  message: string;
  stack?: string;
  requestId?: string;
}

interface FeedbackBundle {
  app: string;
  version: string;
  generated_at: string;
  incident_count: number;
  incidents: FeedbackIncident[];
}
```

---

## §5 PluginInfo / PluginManifest — 插件

### PluginInfo（插件摘要）

```typescript
interface PluginInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  status: 'enabled' | 'disabled' | 'incompatible' | 'error';
  description?: string;
  permissions: PluginPermission[];           // 权限列表
  tag_dimensions: PluginTagDimension[];       // 贡献的标签维度
  ui_contributions?: PluginUIContributions;  // UI 扩展点
  installed_at: string;                      // ISO 8601
  updated_at: string;
}

interface PluginDetail extends PluginInfo {
  manifest_json: Record<string, unknown>;  // 原始 manifest.json
  data_dir?: string;                       // 数据目录
}

interface PluginTagDimension {
  key: string;
  name: string;
  parent: string | null;
  preset_values: string[];
}

interface PluginUIContributions {
  sidebar_menu?: { label: string; icon: string; order: number };
  routes?: string[];
}

type PluginPermission =
  | 'assets:read' | 'assets:write'
  | 'tasks:create' | 'tasks:read' | 'tasks:cancel'
  | 'tags:read' | 'tags:write'
  | 'config:read' | 'config:write';
```

---

## §6 StorageMount / ScanProgress — 存储挂载

### StorageMountDetail

```typescript
type MountType = 'local' | 'sftp' | 's3' | 'webdav';
type ScanStatus = 'progress' | 'completed' | 'stopped' | 'error';

interface StorageMountDetail {
  id: string;
  name: string;
  mount_type: MountType;
  base_path: string;
  enabled: boolean;
  scan_interval: number;                   // 秒
  last_scanned_at?: string;
  asset_count?: number;
  is_default?: boolean;                    // 默认挂载点
}

interface CreateMountRequest {
  name: string;
  mount_type: MountType;
  base_path: string;
}

interface UpdateMountRequest {
  name?: string;
  base_path?: string;
  enabled?: boolean;
  scan_interval?: number;
}
```

### 扫描进度（SSE）

```typescript
interface ScannerProgress {
  scan_id: string;
  current_file?: string;
  scanned: number;
  total: number;
  status: ScanStatus;
}

interface ScanCompletedSummary {
  scan_id: string;
  status: 'completed';
  scanned: number;
  new: number;
  updated: number;
  skipped: number;
}

interface ScanErrorSummary {
  scan_id: string;
  error: string;
  error_code: number;
}
```

---

## §7 LogEntry / Problem — 底部面板

### LogEntry（日志条目）

```typescript
type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';
type LogSource = 'axum' | 'scanner' | 'db' | 'asset' | 'plugin' | 'aigc' | 'http' | 'diagnostic' | 'sse' | 'workbench';

interface LogEntry {
  id: number;                      // 全局单调递增（ring buffer 序号）
  timestamp: string;               // RFC 3339 纳秒精度
  level: LogLevel;
  source: LogSource;
  target?: string;                 // tracing event module path
  message: string;                 // ≤ 8KB 截断
  fields?: Record<string, unknown>;// 结构化字段
}
```

### LogStreamStatus（SSE 状态机）

```typescript
type LogStreamStatus = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed';
```

---

## §8 SplitNode / Tab / SplitLeaf / LeafTab — 工作台分屏

### Tab（模块标签）

```typescript
interface Tab {
  id: string;        // nanoid
  moduleId: string;  // 对应 ModuleDef.id
  title: string;
  icon: string;      // Lucide 图标名
  data?: unknown;    // 模块私有数据
  dirty?: boolean;   // 未保存标记
}
```

### ModuleDef（模块注册协议）

```typescript
interface ModuleDef {
  id: string;                    // "assets" | "ai-services" | "tasks" | "tags" | …
  name: string;                  // "资产管理"
  icon: string;                  // Lucide 图标名
  order?: number;                // ActivityBar 排序权重
  component: ComponentType;      // 主视图组件
  sidebarTabs?: SidebarTabDef[]; // Sidebar 内 Tab 组
  rightPanelComponent?: ComponentType;
}

interface SidebarTabDef {
  id: string;
  label: string;
  icon: string;
  component: ComponentType;
}
```

### SplitNode（递归分屏树）

```typescript
interface LeafNode {
  type: 'leaf';
  id: string;
  tabs: Tab[];
  activeTabId: string | null;    // tabs 为空时 null
}

interface SplitBranch {
  type: 'split';
  id: string;
  direction: 'row' | 'column';
  children: SplitNode[];
  sizes: number[];               // 百分比，总和 100
}

type SplitNode = LeafNode | SplitBranch;
```

### DropZone — 拖拽落点九宫格

```typescript
type DropZone = 'center' | 'left' | 'right' | 'up' | 'down' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
```

### 面板类型

```typescript
type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue' | 'notifications' | 'events';
type RightPanelTab = 'metadata' | 'properties' | 'tags';
```

---

## §9 SourceHealth — 源健康度（运行时派生）

```typescript
type SourceHealthStatus = 'healthy' | 'idle' | 'unhealthy';

interface SourceHealth {
  source: LogSource;
  status: SourceHealthStatus;
  lastSeenMs: number;             // epoch ms（0 = 启动后无日志）
  readyMs?: number;               // healthy 源才可能有
  error?: string;                 // unhealthy 源错误描述
  idleDurationMs?: number;        // 运行时计算
  firstSeenIdleAtMs?: number;     // idle 幂等窗口
}

type SourceHealthMap = Record<LogSource, SourceHealthStatus>;
```

---

## §10 ApiResponse — 通用响应包装

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorDetail;
  warning?: ApiWarningDetail;
  request_id: string;
  page?: number;
  page_size?: number;
  total?: number;
}

interface ApiErrorDetail {
  code: number;
  severity: 'critical' | 'error';
  message: string;
}

interface ApiWarningDetail {
  code: number;
  message: string;
}
```

---

## 附录 A：枚举值速查表

| 枚举 | 值 |
|------|-----|
| `AssetFileType` | image, video, audio, 3d_model, text |
| `MountType` | local, sftp, s3, webdav |
| `ScanStatus` | progress, completed, stopped, error |
| `SortBy` | name, date, size, type |
| `SortOrder` | asc, desc |
| `TaskStatus` | pending, running, paused, completed, failed, cancelled, cancelling |
| `TaskPriority` | low, normal, high, urgent |
| `TaskKind` | task, model, asset, diagnostic |
| `LogLevel` | trace, debug, info, warn, error |
| `LogSource` | axum, scanner, db, asset, plugin, aigc, http, diagnostic, sse, workbench |
| `ModelType` | checkpoint, lora, vae, tts, llm, embedding, upscaler, controlnet, ipadapter |
| `Storage` | hot, cold, external |
| `LifecycleState` | discovered, scanned, identified, favorited, archived, soft_deleted |
| `ScannerState` | idle, scanning, enriching, completed, error, cancelled, paused |
| `IssueLevel` | error, warning, info |
| `IssueSource` | api, react, scanner, plugin, manual, unhandledrejection |
| `PluginPermission` | assets:read/write, tasks:create/read/cancel, tags:read/write, config:read/write |
