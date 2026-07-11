# 09-model-management — UI 原型索引

> **总览**: 7 个 Capability（c1-c7）对应 8 个 UI 原型，按 capability 归类
> **技术栈**: React 19 + Tailwind 4 + shadcn/ui
> **设计稿**: v1.2.0-final（已 approved）

---

## 1. 原型总览

| C# | Capability | 涉及原型 | 原型文件 | UI 入口 |
|----|-----------|---------|---------|--------|
| c1 | Data Layer | — | — | 不涉及 UI（仅 DB schema） |
| c2 | Scanner | 扫描进度 | [scanner-progress.md](./scanner-progress.md) | ModelsPage 顶栏 [扫描] 按钮 |
| c3 | Detail View | 列表 + 详情 | [model-list.md](./model-list.md) + [model-detail.md](./model-detail.md) | ModelsPage 主体 + 详情侧边栏 |
| c4 | Organization | 标签管理 + 依赖图 | [tag-management.md](./tag-management.md) + [dependency-graph.md](./dependency-graph.md) | 详情页 5 个 Tab |
| c5 | Recommend | 智能推荐 | [recommendation-panel.md](./recommendation-panel.md) | ModelsPage 顶栏 [智能推荐] 按钮 |
| c6 | Cold Storage | 归档 + 磁盘图 | [archive-dialog.md](./archive-dialog.md) | 详情页 [归档] 按钮 + ModelsPage 顶栏 [磁盘使用] 按钮 |
| c7 | Ecosystem | 下载对话框 | [model-download-dialog.md](./model-download-dialog.md) | 依赖缺失 [自动补全] 按钮 + 列表 [+] 菜单 |

**总计**: 8 个 UI 原型文件 + 1 个索引文件

---

## 2. 原型详情

### 2.1 c2 — scanner-progress.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c2 Scanner |
| **UI 入口** | ModelsPage 顶栏 [扫描模型仓库] 按钮 → 弹全屏进度面板 |
| **涉及 API** | `POST /api/v1/models/scan` + SSE `/api/v1/models/scan/stream` |
| **4 状态** | 默认（参数配置）/ 加载中（扫描进度 + 步骤）/ 错误（失败 + 重试）/ 完成（统计摘要） |
| **关键交互** | 扩展名白名单勾选 / mtime skip 阈值 / SSE 进度实时更新 / 取消扫描 |
| **移交清单** | SSE 桥接复用 01 scanner / 进度条组件 / 步骤列表组件 |

### 2.2 c3 — model-list.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c3 Detail View（列表视图） |
| **UI 入口** | ModelsPage 主体（默认视图） |
| **涉及 API** | `GET /api/v1/models?type=&family=&capability=&storage=&...` |
| **4 状态** | 默认（网格 + 筛选条）/ 加载骨架屏（查询中）/ 空（无模型）/ 错误（API 失败） |
| **关键交互** | 网格/列表切换 / 9 个 query 维度筛选 / 排序 / 关键字搜索 / 虚拟滚动（>500 时） |
| **移交清单** | useModelsList hook / ModelCard 子组件 / FilterBar 组件 |

### 2.3 c3 — model-detail.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c3 Detail View（详情视图） |
| **UI 入口** | 列表卡片点击 → 侧边栏详情 |
| **涉及 API** | `GET /api/v1/models/:id`（含 4 张子表数据） |
| **4 状态** | 默认（5 个 Tab）/ 加载骨架屏 / 空（数据缺失）/ 错误（model 不存在） |
| **关键交互** | 5 个 Tab 切换（概览/能力/质量/依赖/标签）/ JSON 元数据查看器 / 软删除 + 3s 解锁 |
| **移交清单** | useModelDetail hook / 5 个 Tab 子组件 / JSONViewer 子组件 |

### 2.4 c4 — tag-management.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c4 Organization（标签部分） |
| **UI 入口** | 详情页「标签」Tab [+] 按钮 → 弹添加标签对话框 |
| **涉及 API** | `POST /api/v1/models/:id/tags` + `GET /api/v1/tags?category=model_tag` |
| **4 状态** | 默认（标签名输入 + 推荐标签）/ 加载骨架屏（推荐查询中）/ 空（无推荐）/ 错误（标签名重复） |
| **关键交互** | 颜色选择器 / scope 切换 / 推荐标签快速选择 / 标签 chip 增删 |
| **移交清单** | TagPicker 组件 / 颜色调色板 / 复用 04 tagStore |

### 2.5 c4 — dependency-graph.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c4 Organization（依赖图部分） |
| **UI 入口** | 详情页「依赖图」Tab → 弹依赖关系管理对话框 |
| **涉及 API** | `POST/DELETE /api/v1/models/:id/dependencies` + `GET /reverse-dependencies` |
| **4 状态** | 默认（列表视图）/ 加载骨架屏（查询中）/ 空（无依赖）/ 错误（自循环检测） |
| **关键交互** | 列表/图谱切换 / 添加依赖（关系类型 + is_required）/ 编辑/删除 / 反向查询（被哪些模型依赖） |
| **移交清单** | DependencyGraph 组件（Phase 3 力导向图）/ DependencyList 组件 |

### 2.6 c5 — recommendation-panel.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c5 Recommend |
| **UI 入口** | ModelsPage 顶栏 [智能推荐] 按钮 → 弹全屏推荐面板 |
| **涉及 API** | `GET /api/v1/models/recommend?task=&capability=&min_overall_score=&min_dimension_scores=&include_dependencies=true` |
| **4 状态** | 默认（输入 + 高级筛选 + Top 10）/ 加载骨架屏（SQL 执行中）/ 空（无匹配 + 建议）/ 错误（参数校验失败） |
| **关键交互** | 200ms 防抖 / 能力多选 / 高级筛选展开 / 依赖完整性注解 / 缓存命中指示 / [打开详情] [▶ 推理] 跳转 |
| **移交清单** | useRecommend hook（带 cache_hit）/ StarRating 子组件（与详情页共用）/ DependencyBadge 子组件 |

### 2.7 c6 — archive-dialog.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c6 Cold Storage |
| **UI 入口** | 详情页 [归档到冷库] 按钮 + ModelsPage 顶栏 [磁盘使用] 按钮 + 列表 [批量归档] |
| **涉及 API** | `POST /api/v1/models/:id/archive` / `restore` / `archive { ids }` + `GET /api/v1/disk-usage` + `models/orphans` |
| **4 状态** | 默认（单模型归档确认 + 跨盘判定）/ 进行中（跨盘 copy 进度 + 7 步骤）/ 错误（磁盘不足 + 回滚）/ 完整（磁盘使用面板 + 矩阵表格） |
| **关键交互** | 同盘/跨盘自动判定 / 7 步骤进度推送 / 批量归档 / 软标记归档（不动文件） / 孤儿记录清理 / 磁盘分布饼图 + 条形图 |
| **移交清单** | ArchiveService 后端 + 跨盘 copy 进度回调 / DiskUsagePanel 组件 / OrphanList 组件 |

### 2.8 c7 — model-download-dialog.md

| 字段 | 内容 |
|------|------|
| **能力归属** | c7 Ecosystem（下载部分） |
| **UI 入口** | 详情页依赖缺失 [自动补全] 按钮 + 列表 [+] → [从 Civitai 下载] |
| **涉及 API** | `POST /api/v1/models/civitai/download` + `GET /api/v1/aigc/stream/:id` (SSE 复用 03) |
| **4 状态** | 默认（依赖自动填充 + URL/路径/BLAKE3）/ 加载骨架屏（提交中）/ 进度（流式下载 + BLAKE3 + 7 步骤）/ 错误（3 变体：重复/校验失败/网络中断） |
| **关键交互** | 自动填充（from known-models.yaml）/ 实时进度推送 / 取消下载 / 失败重试（指数退避）/ 下载完成 → 跳转到新 model 详情 |
| **移交清单** | DownloadDialog 组件 / 复用 03 SSE 桥接 / 依赖关系自动建立 / known-models.yaml 解析 |

---

## 3. 复用关系图

```
┌────────────────────────────────────────────────────────────────────────┐
│  ModelsPage（首页）                                                      │
│  ├─ 顶栏: [扫描] [智能推荐] [磁盘使用] [+]                                │
│  ├─ 主体: 模型列表 (model-list.md)                                       │
│  │   └─ 卡片点击 → 详情侧边栏 (model-detail.md)                          │
│  │      └─ 5 个 Tab:                                                   │
│  │         ├─ 概览: 基础信息 + 评分                                      │
│  │         ├─ 能力: 列表 + [+ 添加]                                      │
│  │         ├─ 质量: 7 维度评分                                          │
│  │         ├─ 依赖: dependency-graph.md (列表/图谱)                       │
│  │         └─ 标签: tag-management.md                                   │
│  └─ 工具栏: [批量归档] [批量打标] [批量删除]                              │
└────────────────────────────────────────────────────────────────────────┘

外部入口:
  ├─ 依赖缺失警告 → 详情页 → c7 model-download-dialog.md
  ├─ 依赖图 [下载 missing] → c7 model-download-dialog.md
  └─ 详情页 [归档到冷库] → c6 archive-dialog.md

共享组件:
  ├─ <StarRating> 详情页 + 推荐面板共用
  ├─ <DependencyBadge> 详情页 + 推荐面板 + 依赖图共用
  ├─ <ModelCard> 列表 + 推荐面板共用
  └─ <ProgressBar> 扫描 + 归档 + 下载进度共用
```

---

## 4. Workbench 框架上下文（模块接入标准 v1.0 对齐）

> **标准文件**: [module-integration-standard.md](../../10-app-shell/module-integration-standard.md) v1.0
> **对齐日期**: 2026-07-06（回流）

### 4.1 Workbench 槽位映射表

| 原型文件 | Capability | Workbench 槽位 |
|---------|-----------|---------------|
| `scanner-progress.md` | c2 Scanner | **Dialog**（ModelsPage 顶栏 [扫描] 按钮触发） |
| `model-list.md` | c3 Detail View | **TabPane 主体**（ModelsPage 默认视图） |
| `model-detail.md` | c3 Detail View | **rightPanelComponent**（列表卡片点击 → 右侧面板） |
| `tag-management.md` | c4 Organization | **rightPanel Tab 内部 + Dialog**（详情"标签"Tab 内 + [+] 弹窗） |
| `dependency-graph.md` | c4 Organization | **rightPanel Tab 内部 + Dialog**（详情"依赖图"Tab 内 + [添加依赖] 弹窗） |
| `recommendation-panel.md` | c5 Recommend | **Dialog**（ModelsPage 顶栏 [智能推荐] 按钮触发） |
| `archive-dialog.md` | c6 Cold Storage | **Dialog**（工具栏 [磁盘使用] / 详情 [归档] / 列表 [批量归档] 触发） |
| `model-download-dialog.md` | c7 Ecosystem | **Dialog**（详情依赖缺失 [自动补全] / 列表 [+] 菜单触发） |

### 4.2 组件懒加载清单

| 组件 | 路径 | 懒加载 | 说明 |
|------|------|:----:|------|
| `ModelsPage` | `@/pages/ModelsPage` | ✅ `React.lazy` | B 级入口组件，必须懒加载 |
| `ModelCard` | `@/components/models/ModelCard` | ❌ | 列表子组件，由 ModelsPage 内部引用 |
| `ModelDetail` | `@/components/models/ModelDetail` | ✅ `React.lazy` | rightPanelComponent，懒加载 |
| `FilterBar` | `@/components/models/FilterBar` | ❌ | ModelsPage 内部子组件 |
| `ScannerDialog` | `@/components/models/ScannerDialog` | ❌ | Dialog 子组件，按需渲染 |
| `TagPicker` | `@/components/models/TagPicker` | ❌ | Dialog 子组件 |
| `DependencyList` | `@/components/models/DependencyList` | ❌ | rightPanel Tab 内子组件 |
| `RecommendPanel` | `@/components/models/RecommendPanel` | ❌ | Dialog 子组件，按需渲染 |
| `ArchiveDialog` | `@/components/models/ArchiveDialog` | ❌ | Dialog 子组件，按需渲染 |
| `DiskUsagePanel` | `@/components/models/DiskUsagePanel` | ❌ | Dialog 子组件，按需渲染 |
| `DownloadDialog` | `@/components/models/DownloadDialog` | ❌ | Dialog 子组件，按需渲染 |
| `JSONViewer` | `@/components/models/JSONViewer` | ❌ | rightPanel Tab 内子组件 |
| `StarRating` | `@/components/shared/StarRating` | ❌ | 共享组件，多处引用 |
| `DependencyBadge` | `@/components/shared/DependencyBadge` | ❌ | 共享组件 |
| `ProgressBar` | `@/components/shared/ProgressBar` | ❌ | 共享组件（扫描/归档/下载共用） |

### 4.3 注册清单预览

```typescript
// src/shared/module-registry.tsx — models 模块注册条目
{
  id: 'models',
  name: '模型管理',        // ≤6 字
  icon: 'Boxes',           // Lucide PascalCase（备选: Package / Cpu）
  order: 60,               // plugins=50 之后，预留 aigc=70 / comfyui=80
  component: React.lazy(() => import('@/pages/ModelsPage')),
  // Phase 3 A 级升级时添加:
  // sidebarTabs: [
  //   {
  //     id: 'model-explorer',
  //     label: '模型浏览器',
  //     icon: 'FolderSearch',
  //     component: React.lazy(() => import('@/components/models/ModelExplorer')),
  //   },
  //   {
  //     id: 'scan-history',
  //     label: '扫描历史',
  //     icon: 'History',
  //     component: React.lazy(() => import('@/components/models/ScanHistory')),
  //   },
  // ],
  // rightPanelComponent: React.lazy(() => import('@/components/models/ModelDetail')),
}
```

---

## 5. 设计原则

### 5.1 状态完整性

每个原型必须覆盖 4 状态：默认 / 加载 / 空 / 错误。**不允许只有默认状态**。

### 5.2 占位符规范

- ✅ 用实际文字（如 "写实人像" / "SDXL-1.0-base" / "[选择... ▾]"）
- ❌ 禁止用 `[按钮]` / `[输入框]` / `[XXX]` 占位

### 5.3 文字规范

- 中文为主，关键术语保留英文（如 "BLAKE3" / "LoRA" / "checkpoint"）
- 数字 + 单位用空格分隔（"6.94 GB" / "245 MB/s" / "30s"）
- 时间用 ISO 格式（"2026-07-06 10:23"）或相对时间（"5s 前"）

### 5.4 颜色规范

- 主色: blue-500 / blue-600（shadcn primary）
- 成功: green-500 / green-600
- 警告: yellow-500 / amber-500
- 错误: red-500 / red-600
- 中性: gray-100 ~ gray-900
- 评分专用: amber-400（五星）

### 5.5 字号规范

- 标题: text-lg / text-xl
- 正文: text-sm / text-base
- 辅助: text-xs（说明文字、count 数字）
- 数值: font-mono（路径、ID、size）

### 5.6 间距规范

- 卡片间距: gap-4
- 表单字段: gap-2
- 段落: space-y-4
- 区块: space-y-6 / space-y-8

---

## 6. 与 design v1.2.0-final 的对齐

| design 章节 | 涉及原型 | 实现状态 |
|------------|---------|--------|
| §6.1 扫描流程 | scanner-progress.md | ✅ |
| §6.3 依赖图查询 | dependency-graph.md | ✅（列表）+ Phase 3（图谱） |
| §6.4 智能推荐 | recommendation-panel.md | ✅ |
| §6.5 冷热库归档 | archive-dialog.md | ✅ |
| §6.6 重复检测 | model-list.md（黄/橙边）+ Phase 3 仪表盘 | ✅（边标识） |
| §6.7 孤立记录清理 | archive-dialog.md §4.5 | ✅ |
| §6.9 ModelDownload | model-download-dialog.md | ✅ |
| §11 Phase 1 F-04 | model-list.md | ✅ |
| §11 Phase 1 F-06 | model-detail.md | ✅ |
| §11 Phase 2 F-12 | tag-management.md | ✅ |
| §11 Phase 2 F-13 | dependency-graph.md | ✅ |
| §11 Phase 2 F-14 | archive-dialog.md | ✅ |
| §11 Phase 3 F-20 | recommendation-panel.md | ✅ |
| §11 Phase 3 F-27 | dependency-graph.md（图谱视图） | ⏳ Phase 3（v1.2 留口） |
| §11 Phase 3 F-25 | model-list.md（批量操作） | ✅（批量打标 + 批量归档） |

---

## 7. Phase 规划

| Phase | 涉及原型 | 优先级 | 实施状态 |
|-------|---------|--------|---------|
| **Phase 1** | scanner-progress / model-list / model-detail | P0 必做 | ✅ 已 spec |
| **Phase 2** | tag-management / dependency-graph（列表） / archive-dialog | P0 必做 | ✅ 已 spec |
| **Phase 3** | recommendation-panel / model-download-dialog / dependency-graph（图谱） | P1 增强 | ✅ 已 spec（含图谱占位） |
| **Phase 4** | 智能冷库建议 / AI 评估 / 性能仪表盘 | P2 探索 | ⏳ 未来 spec |

---

## 8. 移交清单总览

### 8.1 给 implementer

- 8 个原型文件已 spec 完成，每个含 4 状态 + 5 段内容（线框图/交互/样式/状态变化/移交）
- 共享组件清单（<StarRating> / <DependencyBadge> / <ModelCard> / <ProgressBar>）已明确
- 复用 03-task-queue 的 SSE 桥接 / 复用 04-tag-system 的 tagStore
- 所有 API 路径已对齐 design v1.2.0-final §9

### 8.2 给 reviewer

- 每个原型 4 状态完整性 → 视觉验收必查
- 占位符使用规范 → 不允许 `[按钮]` 占位
- 文字 + 颜色 + 字号 + 间距规范 → 视觉一致性
- 与 design 章节对齐 → 100% 覆盖 Phase 1-3 涉及功能

### 8.3 给后续阶段

- 7 个 spec 文件（c1-c7）+ 8 个 prototype 文件 + 1 个索引 → contract-writer 输入
- design v1.2.0-final + proposal.md + 7 spec → 完整 spec 套件
- 通过 spec 门禁后 → 进入 contract-writer 阶段（contracts/ 域模型 + API）

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 8 个原型 + 索引 + 复用关系图 + 设计原则 + Phase 规划 |
| 2026-07-06 | 回流 — 模块接入标准 v1.0 对齐：新增 §4 Workbench 框架上下文（槽位映射表/懒加载清单/注册清单预览），§5-§8 节号顺延 |
