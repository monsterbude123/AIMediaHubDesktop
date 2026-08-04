---
layer: fact
---

# define.md — 04 模型管理完整模块

> 变更号: 03-02-model-management | 日期: 2026-07-23 | 状态: 📐 Define | 覆盖旧版（root_path 子任务并入 C5.2）

## 1. Why
桌面端 AIGC 工作室需要本地 AI 模型资产的完整生命周期管理：从扫描发现、哈希识别、元数据关联、多维分类、详细视图、批量操作，到冷热归档、生态下载、智能推荐。当前 03-02-model-management 仅存设计文档，无实现代码。本模块是应用的"模型层"——连接资产系统与 AI 服务网关的枢纽。

## 2. Capabilities (5)

| # | 能力 | 说明 |
|---|------|------|
| C1 | **扫描入库** | walkdir 遍历 + 12 扩展名白名单 + BLAKE3 主哈希/SHA256 降级 + SSE 进度 + 后台 enrich（cm-info + known-models 匹配） |
| C2 | **浏览与组织** | ModelGrid / ModelList 双视图 + 搜索(300ms 防抖) + 类型筛选 + 排序 + TypeTree 树导航 + 5 维度标签筛选 + ImportDropZone 拖拽导入 |
| C3 | **详情与元数据编辑** | RightPanel 5 区详情（基础信息/评分/预览+示例图/能力+质量/推荐+依赖）+ 双源写入(scope=user/auto) + BatchOpsBar 批量操作 |
| C4 | **冷热归档** | 三级存储（hot/cold/external）+ 同盘 rename / 跨盘 copy+delete + 软标记解耦 + 磁盘可视化 + 孤儿检测 |
| C5 | **生态下载与智能推荐** | CivitAI/HuggingFace 浏览 + 下载委托 00-05-task-queue + root_path 配置化(GET/PUT API) + 4 步 JOIN 推荐(Moka LRU) + 依赖完整性注解 |

## 3. Non-Goals
- 不做多 root_path（单根目录；扫描级路径 scan_history.root_path 独立保留）
- 不做模型训练 / LoRA 训练 / 推理执行
- 不做 CivitAI/HuggingFace 评论/社交功能（只读浏览+下载）
- 不做 between-model 版本比较
- 不做 config.toml 热重载（重启生效）
- 不做 .civitai.json 等派生文件写入（DB-only，D9）

## 4. Design
关键设计决策见 `design.md`（10 项），本 define 不再重复。实现以 design.md 决策为硬约束。

## 5. Closure
- [ ] 扫描：walkdir + BLAKE3 主路径 + SHA256 降级 + SSE 进度 → 100 文件 < 10s
- [ ] 列表：ModelGrid 4 分页加载 + 搜索/筛选/排序均可用
- [ ] 详情：RightPanel 5 区全部渲染 + 评分可交互 + 编辑持久化
- [ ] 归档：同盘 rename 原子完成 + 跨盘 copy 含回滚 + SSE 进度
- [ ] 下载：委托 00-05-task-queue → 2 并发 + 3 次重试 + BLAKE3 流式校验
- [ ] 推荐：4 步 JOIN + Moka LRU → 300ms 内返回 Top10
- [ ] 状态机：11 态 lifecycle_state 全部可流转 + UI 行为驱动
- [ ] 契约对齐：22 个 API 端点 + ModelView DTO + Scanner 状态机 与 contracts/ 一致
- [ ] 五态覆盖：loading/empty/normal/error/boundary 每个数据驱动组件完整
- [ ] `models.root_path` 持久化到 settings.toml，GET/PUT API 可用，重启有效
