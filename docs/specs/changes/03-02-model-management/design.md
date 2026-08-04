---
layer: fact
---

# 03-02-model-management — 关键设计决策

> 记录关键设计决策及理由。不罗列所有决策，只列影响架构走向的核心决策。

---

## D1: BLAKE3 主哈希 + SHA256 降级（互斥双列）

**决策**：models 表 `blake3_hash` 和 `sha256_hash` 互斥双列 + `hash_algorithm` 标识。DB CHECK 约束强制互斥。

**理由**：
1. **性能**：BLAKE3 比 SHA256 快 2-3x，1000 文件扫描 < 30s 的 NFR 关键。
2. **兼容**：旧 Civitai 元数据使用 SHA256，保留降级路径用于去重和生态匹配。
3. **安全**：DB CHECK 杜绝 hash 漂移，双哈希不可能同时存在。

**降级路径**：文件锁 / IO 错误 / 权限不足 / 30s 超时 → SHA256；NotFound → 报错（不降级）；SHA256 也失败 → 跳过。

---

## D2: 冷热分层 — 同盘 rename / 跨盘 copy+delete

**决策**：`storage` 字段分 hot / cold / external 三级。同盘用 `rename`（原子 0 IO），跨盘用 `copy+delete + tempfile 失败回滚`。

**理由**：
1. **同盘原子**：`rename` syscall 是原子的，瞬间完成，无 IO 开销。
2. **跨盘必须 copy**：跨盘 rename 在 Windows/Linux 都会退化为 copy+delete，直接实现。
3. **安全回滚**：跨盘 copy 失败时 tempfile 删除，原文件不受影响。
4. **SSE 进度**：批量归档实时推送进度。

**软标记独立**：`is_archived`（软标记）与 `storage`（物理移动）解耦，支持仅标记不移动。

---

## D3: 4 步 JOIN 推荐 + LRU 缓存

**决策**：推荐查询走 4 步 JOIN SQL（capabilities OR → quality_scores 过滤 → recommendations LIKE → rating 排序 LIMIT），用 moka LRU 缓存（100 条，1s TTL）。

**理由**：
1. **纯 SQL 无额外依赖**：4 步 JOIN 全部在 SQLite 内完成，不引入向量搜索或外部推荐引擎。
2. **OR 语义匹配**：capabilities 用 OR 而非 AND，避免过度过滤（用户选 text_to_image + inpainting → 匹配任一即可）。
3. **缓存收益高**：推荐查询昂贵（4 表 JOIN），但结果短期稳定，1s TTL 足够。
4. **写入失效**：任何模型元数据变更（capability/quality/recommendation/tag）自动清空相关缓存，避免脏读。

---

## D4: 11 态 lifecycle_state 状态机

**决策**：`lifecycle_state` 包含 11 个状态（scanned / identified / validated / error / broken / manual / confirmed / deprecated / archived / unknown / unreachable），DB CHECK constraint 强约束。

**理由**：
1. **UI 行为驱动**：不同状态对应不同 UI 过滤（archived 隐藏 / unreachable 隐藏）和操作按钮（archived 只能 restore，soft_deleted 可 confirm-delete）。
2. **丰富过渡**：11 态比简单的 6 态更精确表达模型生命周期的真实状态。broken 区分于 error（前者是文件级别损坏，后者是处理错误）。
3. **known-models 驱动**：scanned → identified 的过渡由 known-models.yaml 匹配触发，自动化识别流程。
4. **DB 强约束**：CHECK IN (...) 防止非法值写入，状态机完整性由 DB 保障。

---

## D5: 复用 00-05-task-queue 做下载

**决策**：生态下载（C7）不重复实现 HTTP Range + 流式 BLAKE3，而是扩展 00-05-task-queue 的 `Capability::ModelDownload`。

**理由**：
1. **零代码冗余**：03 已有 RetryConfig（max_retries=3, exp backoff）+ SSE 推送 + 任务持久化。
2. **UX 一致性**：BottomPanel 统一展示所有任务（AIGC 生成 + 模型下载）。
3. **并发控制**：复用 03 的 max_concurrent=2 限制。

---

## D6: 复用 01-02-tag-system 主表

**决策**：模型标签不建独立表，复用 01-02-tag-system 的 `tags` 表 + `model_tags` 关联表（`category_key='model_tag'`）。

**理由**：
1. **统一查询**：跨模块标签聚合 SQL 可写（资产标签 + 模型标签同源）。
2. **零数据迁移**：04 已有 tags / tag_categories / asset_tags 三表，09 不重建。
3. **启动幂等**：`INSERT OR IGNORE` 注册 `category_key='model_tag'`。

---

## D7: 附属文件 3 字段自动关联

**决策**：扫描时自动关联同名 `.cm-info.json` / `.preview.{png,jpg,webp}` / `.yaml` 文件到 models 表 3 个字段。

**理由**：
1. **AIGC 社区约定**：Civitai / ComfyUI 通用命名规范，无需用户配置。
2. **零 schema 膨胀**：3 列直接在 models 表上，不建额外关联表。
3. **插入时立即关联**：`link_auxiliary_files()` 在 INSERT 后同步执行。

---

## D8: 扫描两遍分离（walkdir + 后台 enrich）

**决策**：第一遍 walkdir + hash 同步完成（< 1s），第二遍 `tokio::spawn` 异步 enrich（cm-info.json 嗅探 + known-models 匹配）。

**理由**：
1. **UX 优先**：扫描完成后列表立即可见，元数据后台渐进填充。
2. **不阻塞**：enrich 是 IO 密集型（读 cm-info.json + 匹配 known-models），异步执行不影响 UI 响应。

---

## D9: 不写 .civitai.json 派生文件（DB-only）

**决策**：所有元数据完全落 DB，不写任何派生文件。

**理由**：
1. **单一真相源**：DB 唯一来源，SQL JOIN 直接查询。
2. **零漂移**：文件/DB 双源必然漂移，DB-only 杜绝。
3. **灵活扩展**：`aigc_meta` JSON 字段支持任意扩展。

---

## D10: 12 扩展名白名单 + 大小写不敏感

**决策**：12 扩展名白名单过滤，不走 magic number 嗅探。

**理由**：
1. **AIGC 覆盖 99%**：safetensors / ckpt / pt / gguf / bin / pth / onnx / engine / mar / pb / tflite / mlmodel。
2. **首扫快 5x**：不读文件头，纯扩展名过滤。
3. **大小写不敏感**：`to_lowercase()` 保证 `Model.SAFETENSORS` 等大写扩展名被识别。

---

## 版本记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-22 | v1.0.0 | 初始版本 — 10 个关键设计决策 |
