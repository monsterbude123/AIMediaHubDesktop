---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 01-02-tag-system — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) + [01-01-ai-services 模型识别能力](docs/specs/changes/01-01-ai-services)

## Requirements

### REQ-1: 维度树管理

`tag_categories` 表结构（已存在）：
- `id`, `name`, `parent_id`, `scope` (system|app:{id}|user), `description`, `order_index`

API：
- `GET /api/v1/tag-categories?scope=...` — 树形返回
- `POST /api/v1/tag-categories` — 新增维度
- `PUT /api/v1/tag-categories/{id}` — 更新（仅 owner scope）
- `DELETE /api/v1/tag-categories/{id}` — 删除（含 cascade tags + asset_tags）

### REQ-2: 标签实例 CRUD

`tags` 表结构（已存在）：
- `id`, `category_id`, `name`, `metadata` (JSON), `created_at`

API：
- `GET /api/v1/tags?category_id=...`
- `POST /api/v1/tags` (含 category_id 必填)
- `PUT /api/v1/tags/{id}`
- `DELETE /api/v1/tags/{id}`（含 cascade asset_tags）

### REQ-3: 资产打标

`asset_tags` 表结构（已存在）：
- `asset_id`, `tag_id`, `source` (manual|auto_rule|ai|plugin), `confidence` (float, only for ai)

API：
- `POST /api/v1/assets/{id}/tags` — 打标（body: tag_ids[] 或新建 tag）
- `DELETE /api/v1/assets/{id}/tags/{tag_id}`
- `GET /api/v1/assets/{id}/tags`

### REQ-4: 维度筛选

`GET /api/v1/tags/query?dim=character&value=主角&page=...&page_size=...`：

- 返回 `{asset_ids: [...], total: N}` 
- 支持多维度：`?dim=character&value=主角&dim=model&value=SD_XL` (AND)
- 支持 OR：`?match=any`

### REQ-5: 自动规则

`tag_rules` 表（待建）：
- `id`, `matcher_type` (file_path_regex|prompt_keyword|model_name), `matcher_value`, `action` (add_tag), `tag_target`

引擎：扫描器、模型推理任务、导入脚本完成后批量触发。
API：
- `GET /api/v1/tag-rules`
- `POST /api/v1/tag-rules`

## Invariants（Stub）

- **INV-TAG-01**: scope 不能从低升（user → app / app → system）— 防止插件提权
- **INV-TAG-02**: 删除 scope=system 维度必须 owner=platform
- **INV-TAG-03**: 同一维度下标签 name 唯一（不区分大小写）

## BDD Scenarios（Stub）

#### Scenario: scope 隔离 — 插件不能改 system 维度
Given 插件 P 注册 scope=app:P
When 试图 PUT /api/v1/tag-categories/{system_id}
Then 403（系统维度保护）

#### Scenario: 多维筛选
Given 资产 A 有 tag.character=主角, tag.model=SD_XL
When GET /api/v1/tags/query?dim=character&value=主角&dim=model&value=SD_XL
Then 返回含 A

#### Scenario: 自动规则触发
Given 扫描器发现 file 路径含 `character_主角_v1.png`
And 规则 matcher = `file_path_regex` value = `character_(\w+)_v\d`
When 文件入库
Then 自动打 tag.category=character, tag.name=`主角`

## E2E Checklist

- [ ] Playwright: 创建维度 → 添加标签 → 打标资产 → 多维筛选验证
- [ ] 性能：10 万资产 × 8 维度筛选 p95 <100ms

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。


## 4. ADDED Requirementsï¼ˆåŽŸåž‹åæŽ¨ï¼‰

> **å˜æ›´èŒƒå›´**: åŸºäºŽ `aigc-desktop-ui.design/pages/tags.html` åŽŸåž‹åæŽ¨è¡¥å…¨å‰ç«¯ UI è¡Œä¸ºã€é”™è¯¯è¾¹ç•Œã€æŒä¹…åŒ–è¯­ä¹‰ã€å¹¶å‘çº¦æŸã€API è¡Œä¸ºç»†åŒ–ã€‚
> **æƒå¨å®žçŽ°**: å‰ç«¯ `src/components/tags/` + åŽç«¯ `src-tauri/src/modules/tag-system/`ï¼ˆcategories/tags/asset_tags/rulesï¼‰ã€‚

### Requirement: REQ-TAGS-UI-01 â€” æ ‡ç­¾ç®¡ç†ä¸‰æ å¸ƒå±€

`TagManagementPage` æ¸²æŸ“ ActivityBar + Sidebar (w-64) + Center + RightPanel (w-96) + BottomPanel (h-28) + StatusBar (h-7)ï¼Œä¸‰æ ç‹¬ç«‹æ»šåŠ¨ï¼Œäº’ä¸å½±å“ã€‚

#### Scenario: ä¸‰æ é¦–æ¬¡æŒ‚è½½

- **GIVEN** ç”¨æˆ·å¯¼èˆªåˆ° `/tags` è·¯ç”±
- **WHEN** `TagManagementPage` æŒ‚è½½
- **THEN** Sidebar æ¸²æŸ“ç»´åº¦æ ‘ï¼ˆé£Žæ ¼/ä¸»é¢˜/è´¨é‡/æ¥æº ç­‰ï¼‰+ è‡ªåŠ¨è§„åˆ™ Tab
- **AND** Center æ¸²æŸ“ Toolbar (Search + æ–°å»ºæ ‡ç­¾ + æ‰¹é‡æ ‡è®° + ç»´åº¦ç­›é€‰) + TagsTableï¼ˆæ ‡ç­¾å/ç»´åº¦/å…³è”èµ„äº§/è‡ªåŠ¨è§„åˆ™/åˆ›å»ºæ—¶é—´/æ“ä½œ 6 åˆ—ï¼‰
- **AND** RightPanel æ¸²æŸ“æ ‡ç­¾è¯¦æƒ… Header + TagPreview + 6 å±žæ€§é¡¹ + å…³è”èµ„äº§é¢„è§ˆ 4 ç¼©ç•¥å›¾ + è‡ªåŠ¨è§„åˆ™åˆ—è¡¨ + ç¼–è¾‘æ ‡ç­¾ / ç®¡ç†è§„åˆ™ æŒ‰é’®
- **AND** BottomPanel æ¸²æŸ“ æ—¥å¿— / ç»ˆç«¯ åŒ Tab + æ—¥å¿—å†…å®¹ 5 è¡Œæ ·ä¾‹
- **AND** StatusBar æ˜¾ç¤º è¿žæŽ¥çŠ¶æ€æŒ‡ç¤º + `54 ä¸ªæ ‡ç­¾ Â· 4 ä¸ªç»´åº¦` æ±‡æ€» + ç‰ˆæœ¬å·

#### Scenario: Sidebar ç»´åº¦æŠ˜å åˆ‡æ¢

- **GIVEN** Sidebar ä¸­ã€Œé£Žæ ¼ã€èŠ‚ç‚¹å·²å±•å¼€ï¼ˆchevron-downï¼‰
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œé£Žæ ¼ã€èŠ‚ç‚¹æ ‡é¢˜
- **THEN** chevron åˆ‡æ¢ä¸º chevron-rightï¼Œå­æ ‡ç­¾è¡Œï¼ˆå†™å®ž/åŠ¨æ¼«/æ²¹ç”»/æ°´å½©ï¼‰DOM éšè—
- **AND** èŠ‚ç‚¹è®¡æ•° `23 æ ‡ç­¾` ä»å¯è§
- **AND** çŠ¶æ€ä¿å­˜åœ¨ `tagStore.expandedDimIds: Set<string>`ï¼Œåˆ·æ–°åŽæ¢å¤ï¼ˆZustand persistï¼‰

#### Scenario: Sidebar ç»´åº¦é€‰æ‹©é«˜äº®

- **GIVEN** Sidebar å±•ç¤ºå¤šç»´åº¦è¡Œ
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œå†™å®žã€æ ‡ç­¾è¡Œ
- **THEN** è¯¥è¡ŒèƒŒæ™¯åˆ‡æ¢ä¸º `var(--aigc-accent)`ï¼Œæ–‡å­—è‰² `var(--aigc-foreground)`
- **AND** TagsTable åŒæ­¥è¿‡æ»¤ä¸º `category_id=é£Žæ ¼ AND tag_name=å†™å®ž` èŒƒå›´
- **AND** RightPanel åŠ è½½å†™å®žæ ‡ç­¾è¯¦æƒ…
- **AND** ä»…å…è®¸ 1 ä¸ª tag åŒæ—¶é«˜äº®ï¼ˆå•é€‰è¯­ä¹‰ï¼‰

#### Scenario: TagsTable è¡Œé€‰ä¸­ä¸Žè¯¦æƒ…è”åŠ¨

- **GIVEN** TagsTable æ¸²æŸ“å¤šè¡Œæ ‡ç­¾
- **WHEN** ç”¨æˆ·ç‚¹å‡»ä»»æ„è¡Œä¸»ä½“ï¼ˆéžæ“ä½œæŒ‰é’®åŒºï¼‰
- **THEN** è¯¥è¡ŒèƒŒæ™¯å˜ä¸º accent é€‰ä¸­æ€
- **AND** RightPanel `selectedTagId` æ›´æ–°
- **AND** RightPanel é‡æ–°è¯·æ±‚ `GET /api/v1/tags/{id}` åŠ è½½æœ€æ–°å…ƒæ•°æ®

#### Scenario: TagsTable æ“ä½œåˆ—ç‚¹å‡»ä¸è§¦å‘è¡Œé€‰ä¸­

- **GIVEN** TagsTable è¡Œæ“ä½œåˆ—å« ç¼–è¾‘ (pencil) / åˆ é™¤ (trash-2) ä¸¤ä¸ªæŒ‰é’®
- **WHEN** ç”¨æˆ·ç‚¹å‡»ç¼–è¾‘æˆ–åˆ é™¤æŒ‰é’®
- **THEN** `e.stopPropagation()` é˜»æ­¢è¡Œé€‰ä¸­äº‹ä»¶
- **AND** ä»…è§¦å‘å¯¹åº”ç¼–è¾‘ / åˆ é™¤å¯¹è¯æ¡†

#### Scenario: BottomPanel æ—¥å¿—å®žæ—¶æ»šåŠ¨

- **GIVEN** BottomPanel æ—¥å¿— Tab å¤„äºŽæ¿€æ´»æ€
- **WHEN** SSE `tags:log` æµæŽ¨é€æ–°æ—¥å¿—æ¡ç›®
- **THEN** æ—¥å¿—å®¹å™¨è‡ªåŠ¨è¿½åŠ åˆ°æœ«å°¾
- **AND** è‹¥ `scrollTop + clientHeight >= scrollHeight - 50`ï¼ˆç”¨æˆ·å·²è´´åº•ï¼‰åˆ™è‡ªåŠ¨æ»šåŠ¨åˆ°æ–°æ¡ç›®
- **AND** è‹¥ç”¨æˆ·å·²å‘ä¸Šæ»šåŠ¨å›žçœ‹åŽ†å²ï¼Œåˆ™**ä¸**è‡ªåŠ¨æ»šåŠ¨ï¼ˆä¿æŠ¤é˜…è¯»ï¼‰

### Requirement: REQ-TAGS-STORE-01 â€” tagStore çŠ¶æ€æœº

`tagStore` (Zustand) ç®¡ç†ç»´åº¦æ ‘ã€æ ‡ç­¾åˆ—è¡¨ã€é€‰ä¸­æ€ã€é¢æ¿å¯è§æ€§ã€Tab çŠ¶æ€ï¼Œ5 ä¸ªçŠ¶æ€å­—æ®µ + 4 ä¸ª actionã€‚

#### Scenario: Store å­—æ®µåˆå§‹åŒ–

- **GIVEN** é¦–æ¬¡è®¿é—® `/tags` è·¯ç”±
- **WHEN** `tagStore` åˆ›å»º
- **THEN** `dimensions: TagCategory[] = []`ï¼ˆå¾… fetch å¡«å……ï¼‰
- **AND** `tags: Tag[] = []`
- **AND** `selectedTagId: string | null = null`
- **AND** `expandedDimIds: Set<string> = new Set(['dim-style', 'dim-theme'])`ï¼ˆé»˜è®¤å±•å¼€ 2 ä¸ªï¼‰
- **AND** `activeTab: 'dimension' | 'rules' = 'dimension'`

#### Scenario: é€‰ä¸­æ ‡ç­¾è”åŠ¨ TagsTable + RightPanel

- **GIVEN** `selectedTagId = null`
- **WHEN** user action è§¦å‘ `selectTag(tagId)`
- **THEN** `selectedTagId = tagId`
- **AND** TagsTable æ´¾ç”Ÿé€‰æ‹©å™¨é«˜äº®å¯¹åº”è¡Œ
- **AND** RightPanel æ´¾ç”Ÿé€‰æ‹©å™¨é‡æ–° fetch è¯¦æƒ…

#### Scenario: Zustand persist é…ç½®

- **GIVEN** Zustand ä¸­é—´ä»¶å¯ç”¨
- **WHEN** store çŠ¶æ€å˜æ›´
- **THEN** `expandedDimIds`, `activeTab`, `selectedDimFilterId` å†™å…¥ `localStorage` (key: `aigc-tags-store-v1`)
- **AND** `tags` åˆ—è¡¨**ä¸**æŒä¹…åŒ–ï¼ˆæ¯æ¬¡ä»Ž API æ‹‰å–ï¼Œé¿å…æ•°æ®é™ˆæ—§ï¼‰
- **AND** `selectedTagId` **ä¸**æŒä¹…åŒ–ï¼ˆåˆ·æ–°åŽæ¸…ç©ºé€‰ä¸­ï¼Œé¿å…æŒ‡å‘å·²åˆ é™¤æ ‡ç­¾ï¼‰

#### Scenario: localStorage ä¸å¯ç”¨é™çº§

- **GIVEN** ç”¨æˆ·éšç§æ¨¡å¼ç¦ç”¨ localStorage
- **WHEN** Zustand persist ä¸­é—´ä»¶å¯åŠ¨
- **THEN** æ•èŽ· `SecurityError` æˆ– `QuotaExceededError`
- **AND** é™çº§ä¸ºå†…å­˜æ€ï¼ˆä¸æŠ›é”™ï¼Œä¸é˜»æ–­ UI æ¸²æŸ“ï¼‰

### Requirement: REQ-TAGS-BE-01 â€” æ ‡ç­¾ CRUD æŽ¥å£å¥‘çº¦

`tags` è¡¨ 4 ç«¯ç‚¹ + 1 æ‰¹é‡ç«¯ç‚¹ + 1 æŸ¥è¯¢ç«¯ç‚¹ï¼Œæ‰€æœ‰ mutation èµ° scope æ ¡éªŒã€‚

#### Scenario: åˆ›å»ºæ ‡ç­¾å¿…å¡«å­—æ®µæ ¡éªŒ

- **GIVEN** å®¢æˆ·ç«¯å‘é€ `POST /api/v1/tags` body `{name: ""}`
- **WHEN** handler æ ¡éªŒ `name.trim().is_empty()`
- **THEN** å“åº” `400` + æ¶ˆæ¯ `"name ä¸èƒ½ä¸ºç©º"`
- **AND** ä¸å†™å…¥æ•°æ®åº“

#### Scenario: åˆ›å»ºæ ‡ç­¾é‡åæ‹’ç»ï¼ˆåŒç»´åº¦å†…ï¼‰

- **GIVEN** `tags` è¡¨å­˜åœ¨ (category_id=1, name="å†™å®ž")
- **WHEN** åŒç»´åº¦ä¸‹å†æ¬¡ `POST /api/v1/tags {category_id: 1, name: "å†™å®ž"}`
- **THEN** SQL UNIQUE çº¦æŸè§¦å‘
- **AND** å“åº” `409 Conflict` + æ¶ˆæ¯ `"ç»´åº¦ 'é£Žæ ¼' ä¸‹å·²å­˜åœ¨æ ‡ç­¾ 'å†™å®ž'"`
- **AND** **ä¸åŒºåˆ†å¤§å°å†™**æ¯”è¾ƒï¼ˆ"å†™å®ž" ä¸Ž "å†™å¯¦" / "XIESHI" è§†ä¸ºåŒå â€” INV-TAG-03ï¼‰

#### Scenario: PUT æ ‡ç­¾ä¿ç•™ source=manual æ ‡è®°

- **GIVEN** æ ‡ç­¾ T ç”±ç”¨æˆ·æ‰‹åŠ¨åˆ›å»ºï¼ˆasset_tags.source=manualï¼‰
- **WHEN** `PUT /api/v1/tags/T {name: "æ–°åç§°", color: "#FF0000"}`
- **THEN** ä»…æ›´æ–° `name` + `metadata.color`
- **AND** `tags.created_by` ä¸Ž `asset_tags.source` ä¸å˜

#### Scenario: DELETE æ ‡ç­¾çº§è”åˆ é™¤ asset_tags

- **GIVEN** æ ‡ç­¾ T è¢« 3 ä¸ªèµ„äº§å¼•ç”¨ï¼ˆasset_tags è¡Œå­˜åœ¨ï¼‰
- **WHEN** `DELETE /api/v1/tags/T`
- **THEN** äº‹åŠ¡å†…å…ˆ `DELETE FROM asset_tags WHERE tag_id = T`ï¼ˆ3 è¡Œï¼‰
- **AND** å† `DELETE FROM tags WHERE id = T`ï¼ˆ1 è¡Œï¼‰
- **AND** å“åº” `200` + `{deleted_tags: 1, cascaded_asset_tags: 3}`

#### Scenario: æ‰¹é‡æ‰“æ ‡æŽ¥å£å¹‚ç­‰æ€§

- **GIVEN** èµ„äº§ A å·²å­˜åœ¨ tag T1ï¼ˆasset_tags è¡Œå­˜åœ¨ï¼‰
- **WHEN** `POST /api/v1/assets/A/tags` body `{tag_ids: ["T1", "T2"]}`
- **THEN** äº‹åŠ¡å†… `INSERT OR IGNORE INTO asset_tags(asset_id, tag_id, source)` æ‰§è¡Œ
- **AND** é‡å¤ T1 ä¸æŠ›é”™ï¼ˆduplicate row é™é»˜å¿½ç•¥ï¼‰
- **AND** T2 æˆåŠŸæ’å…¥
- **AND** å“åº” `200` + `{added: 1, skipped: 1}`

#### Scenario: æ‰¹é‡ç§»é™¤æ ‡ç­¾æŽ¥å£

- **GIVEN** èµ„äº§ A æœ‰ tags=[T1, T2, T3]
- **WHEN** `DELETE /api/v1/assets/A/tags` body `{tag_ids: ["T1", "T2"]}`
- **THEN** äº‹åŠ¡ `DELETE FROM asset_tags WHERE asset_id=A AND tag_id IN ('T1','T2')`
- **AND** å“åº” `200` + `{removed: 2}`
- **AND** T3 å…³è”ä¿ç•™

### Requirement: REQ-TAGS-BE-02 â€” ç»´åº¦æŸ¥è¯¢ä¸Žç­›é€‰æŽ¥å£

`/api/v1/tag-categories` + `/api/v1/tags/query` ä¸¤ä¸ªæŸ¥è¯¢ç«¯ç‚¹ã€‚

#### Scenario: ç»´åº¦æ ‘é€’å½’æŸ¥è¯¢

- **GIVEN** `tag_categories` è¡¨å­˜åœ¨ 3 çº§åµŒå¥—ï¼šæ ¹(L1) â†’ å­(L2) â†’ å­™(L3)
- **WHEN** `GET /api/v1/tag-categories?scope=system`
- **THEN** SQL CTE é€’å½’ `WITH RECURSIVE category_tree AS (...)` æ‰§è¡Œ
- **AND** å“åº” `200` + åµŒå¥— JSON `[{id, name, children: [...]}]`
- **AND** scope è¿‡æ»¤ï¼š`scope=system` è¿”å›žç³»ç»Ÿç»´åº¦ï¼›`scope=app:P` è¿”å›žåº”ç”¨ P + ç”¨æˆ·ç§æœ‰ï¼›`scope=user` ä»…è¿”å›ž user ç»´åº¦

#### Scenario: å¤šç»´ AND ç­›é€‰

- **GIVEN** èµ„äº§è¡¨ 100 è¡Œï¼Œå…¶ä¸­ 5 è¡ŒåŒæ—¶æœ‰ tag.character=ä¸»è§’ ä¸” tag.model=SD_XL
- **WHEN** `GET /api/v1/tags/query?dim=character&value=ä¸»è§’&dim=model&value=SD_XL`
- **THEN** SQL å¤š JOIN: `assets a JOIN asset_tags at1 ON ... JOIN tags t1 JOIN asset_tags at2 ON ... JOIN tags t2 JOIN tag_categories tc1 WHERE tc1.name='character' AND t1.name='ä¸»è§’' AND tc2.name='model' AND t2.name='SD_XL'`
- **AND** å“åº” `{asset_ids: [...], total: 5}`

#### Scenario: OR åŒ¹é…æ¨¡å¼

- **GIVEN** 10 èµ„äº§æœ‰ `é£Žæ ¼=å†™å®ž`ï¼Œ8 èµ„äº§æœ‰ `ä¸»é¢˜=é£Žæ™¯`ï¼ˆé‡å  3ï¼‰
- **WHEN** `GET /api/v1/tags/query?dim=character&value=ä¸»è§’&match=any&dim=theme&value=é£Žæ™¯`
- **THEN** SQL `WHERE (dim1 conditions) OR (dim2 conditions)` æ‰§è¡Œ
- **AND** å“åº”å«å…¨éƒ¨ 18 èµ„äº§ï¼ˆåŽ»é‡ï¼‰

#### Scenario: åˆ†é¡µå‚æ•°è¾¹ç•Œ

- **GIVEN** å®¢æˆ·ç«¯å‘é€ `?page=0` æˆ– `?page_size=0` æˆ– `?page_size=1000`
- **WHEN** handler æ ¡éªŒ
- **THEN** `page=0` â†’ è‡ªåŠ¨ä¿®æ­£ä¸º `page=1`
- **AND** `page_size=0` â†’ è‡ªåŠ¨ä¿®æ­£ä¸º `page_size=20`ï¼ˆé»˜è®¤ï¼‰
- **AND** `page_size>100` â†’ æˆªæ–­ä¸º 100ï¼ˆé˜² DoSï¼‰

#### Scenario: æŸ¥è¯¢è¶…æ—¶è¿”å›ž 504

- **GIVEN** 100 ä¸‡èµ„äº§è¡¨ + æœªå‘½ä¸­ç´¢å¼•
- **WHEN** SQL æ‰§è¡Œè¶…è¿‡ 5 ç§’
- **THEN** `tokio::time::timeout` è§¦å‘
- **AND** å“åº” `504 Gateway Timeout` + æ¶ˆæ¯ `"ç»´åº¦ç­›é€‰è¶…æ—¶ï¼ˆ>5sï¼‰ï¼Œè¯·ç¼©å°èŒƒå›´"`

### Requirement: REQ-TAGS-STATE-01 â€” æ ‡ç­¾çŠ¶æ€æœºä¸Žé€‰ä¸­æ€ä¼ æ’­

RightPanel è¯¦æƒ…é¢æ¿åŸºäºŽ `selectedTagId` ä¸Ž `tags` å…ƒæ•°æ® 5 æ€åˆ‡æ¢ã€‚

#### Scenario: æœªé€‰ä¸­æ€ç©ºè¯¦æƒ…

- **GIVEN** `selectedTagId = null`
- **WHEN** RightPanel æ¸²æŸ“
- **THEN** æ˜¾ç¤ºç©ºçŠ¶æ€å ä½æ–‡æ¡ˆ `ä»Žå·¦ä¾§é€‰æ‹©æ ‡ç­¾æŸ¥çœ‹è¯¦æƒ…`
- **AND** æ ‡ç­¾é¢„è§ˆåŒºä¸æ¸²æŸ“å½©è‰² chip
- **AND** 6 å±žæ€§é¡¹ä¸æ¸²æŸ“

#### Scenario: é€‰ä¸­æ€åŠ è½½

- **GIVEN** `selectedTagId = "tag-realistic"` + `tags` åˆ—è¡¨å·²å«å…¶å…ƒæ•°æ®
- **WHEN** RightPanel æ¸²æŸ“
- **THEN** åŠ è½½æ€æ˜¾ç¤ºï¼ˆ< 50ms å‘½ä¸­æœ¬åœ° store å³æ—  loadingï¼‰
- **AND** Header æ˜¾ç¤º `æ ‡ç­¾è¯¦æƒ…` + æœ€å¤§åŒ–æŒ‰é’® + å…³é—­æŒ‰é’®
- **AND** TagPreview åŒºæ¸²æŸ“ `å†™å®ž` chipï¼ˆè“è‰² `rgba(59,130,246,0.1)` èƒŒæ™¯ + `#60A5FA` å­—è‰²ï¼‰

#### Scenario: é€‰ä¸­æ€å®Œæ•´æ¸²æŸ“

- **GIVEN** æ ‡ç­¾ T å…ƒæ•°æ®å®Œæ•´ï¼ˆç»´åº¦/å…³è”èµ„äº§/è‡ªåŠ¨è§„åˆ™æ•°/åˆ›å»ºæ—¶é—´/æè¿°ï¼‰
- **WHEN** RightPanel æ¸²æŸ“
- **THEN** 6 å±žæ€§é¡¹ä¾æ¬¡æ¸²æŸ“ï¼šç»´åº¦ / å…³è”èµ„äº§æ•° / è‡ªåŠ¨è§„åˆ™æ•° / åˆ›å»ºæ—¶é—´ / æè¿°
- **AND** å…³è”èµ„äº§é¢„è§ˆåŒºæ˜¾ç¤º 4 ä¸ªç¼©ç•¥å›¾ï¼ˆå‰ 3 ä¸ªæ™®é€š + ç¬¬ 4 ä¸ª `+42` å¾½ç« æ˜¾ç¤ºä½™æ•°ï¼‰
- **AND** è‡ªåŠ¨è§„åˆ™åŒºæ˜¾ç¤º max(2, å®žé™…æ¡æ•°) æ¡è§„åˆ™ï¼Œæ¯æ¡å«å›¾æ ‡ + æè¿° + åŒ¹é…èµ„äº§æ•°

#### Scenario: é€‰ä¸­æ€å…ƒæ•°æ®åˆ·æ–°

- **GIVEN** æ ‡ç­¾ T é€‰ä¸­ä¸­ï¼Œå¤–éƒ¨è§¦å‘æ ‡ç­¾é‡å‘½å (PUT 200)
- **WHEN** `tagStore.updateTagInList(T)` è°ƒç”¨
- **THEN** RightPanel æ´¾ç”Ÿ selector è§¦å‘é‡æ¸²æŸ“
- **AND** æ ‡ç­¾å + é¢œè‰² chip å®žæ—¶æ›´æ–°
- **AND** ä¸é‡ç½® `selectedTagId`ï¼ˆä¿æŒé€‰ä¸­ï¼‰

#### Scenario: æ ‡ç­¾è¢«åˆ é™¤åŽæ¸…ç©ºé€‰ä¸­æ€

- **GIVEN** RightPanel å½“å‰å±•ç¤ºæ ‡ç­¾ T
- **WHEN** å…¶ä»–è§†å›¾åˆ é™¤ Tï¼ˆDELETE 200ï¼‰
- **THEN** SSE `tags:changed` äº‹ä»¶æºå¸¦ `tagId: T` + `action: deleted` æŽ¨é€
- **AND** `tagStore.removeTagFromList(T)` æ‰§è¡Œ
- **AND** `selectedTagId` è‹¥ä»ç­‰äºŽ T â†’ ç½® `null`
- **AND** RightPanel è‡ªåŠ¨åˆ‡å›žç©ºçŠ¶æ€

### Requirement: REQ-TAGS-ERR-01 â€” é”™è¯¯è¾¹ç•Œä¸Žé™çº§

TagManagementPage è¦†ç›–åŠ è½½å¤±è´¥ / æ“ä½œå¤±è´¥ / å†™å…¥å†²çª 3 ç±»è¾¹ç•Œï¼Œç»Ÿç»Ÿèµ° ErrorBoundary + Toast åŒå±‚ã€‚

#### Scenario: TagsTable åŠ è½½å¤±è´¥

- **GIVEN** `GET /api/v1/tags` è¿”å›ž `500`
- **WHEN** React Query æ•èŽ·é”™è¯¯
- **THEN** TagsTable æ¸²æŸ“ ErrorBoundary fallback
- **AND** fallback æ˜¾ç¤º `æ ‡ç­¾åŠ è½½å¤±è´¥` + ã€Œé‡è¯•ã€æŒ‰é’®
- **AND** ç‚¹å‡»ã€Œé‡è¯•ã€è°ƒç”¨ `query.refetch()`
- **AND** é¡¶éƒ¨ Toast å¼¹å‡º `error` çº§åˆ« 5s è‡ªåŠ¨æ¶ˆå¤±

#### Scenario: æ–°å»ºæ ‡ç­¾é‡å 409

- **GIVEN** ç”¨æˆ·åœ¨æ–°å»ºå¯¹è¯æ¡†è¾“å…¥ `name="å†™å®ž"` é€‰ç»´åº¦ `é£Žæ ¼`
- **WHEN** ç‚¹å‡»ã€Œä¿å­˜ã€è§¦å‘ `POST /api/v1/tags`
- **AND** åŽç«¯å“åº” `409 Conflict` æ¶ˆæ¯ `"ç»´åº¦ 'é£Žæ ¼' ä¸‹å·²å­˜åœ¨æ ‡ç­¾ 'å†™å®ž'"`
- **THEN** è¡¨å•è¾“å…¥æ¡†è¾¹æ¡†å˜çº¢ï¼ˆaria-invalid=trueï¼‰
- **AND** è¾“å…¥æ¡†ä¸‹æ–¹æ˜¾ç¤º error æ–‡æ¡ˆï¼ˆå–åŽç«¯ `message`ï¼‰
- **AND** ä¿å­˜æŒ‰é’®ä¿æŒå¯ç”¨ï¼ˆç”¨æˆ·å¯æ”¹ååŽé‡è¯•ï¼‰

#### Scenario: åˆ é™¤è¢«å¼•ç”¨çš„æ ‡ç­¾

- **GIVEN** æ ‡ç­¾ T è¢« 5 ä¸ªèµ„äº§å¼•ç”¨
- **WHEN** ç”¨æˆ·ç‚¹å‡»åˆ é™¤æŒ‰é’® + äºŒæ¬¡ç¡®è®¤å¯¹è¯æ¡†ã€Œåˆ é™¤ã€
- **THEN** å¼¹å‡ºè­¦ç¤ºå¯¹è¯æ¡† `è¯¥æ ‡ç­¾è¢« 5 ä¸ªèµ„äº§å¼•ç”¨ï¼Œåˆ é™¤å°†ç§»é™¤æ‰€æœ‰å…³è”ã€‚æ˜¯å¦ç»§ç»­ï¼Ÿ`
- **AND** ç”¨æˆ·ç¡®è®¤åŽè¯·æ±‚ `DELETE /api/v1/tags/T`
- **AND** åŽç«¯æ‰§è¡Œçº§è”åˆ é™¤ï¼ˆ5 è¡Œ asset_tags + 1 è¡Œ tagï¼‰
- **AND** TagsTable è¡Œç§»é™¤ + Toast `å·²åˆ é™¤æ ‡ç­¾ã€Œå†™å®žã€å¹¶æ¸…ç† 5 æ¡å…³è”`
- **AND** äºŒæ¬¡ç¡®è®¤å¯¹è¯æ¡†éœ€å¤é€‰ `æˆ‘å·²çŸ¥æ™“æ­¤æ“ä½œä¸å¯æ’¤é”€` å¤é€‰æ¡†æ‰è§£é”ã€Œåˆ é™¤ã€æŒ‰é’®ï¼ˆé˜²è¯¯åˆ  â€” INV-TAG-04ï¼‰

#### Scenario: ç½‘ç»œæ–­å¼€æ—¶æ“ä½œæŽ’é˜Ÿ

- **GIVEN** SSE `tags:status` æŽ¨é€ `status: 'disconnected'`
- **WHEN** ç”¨æˆ·å°è¯•æ–°å»º / ç¼–è¾‘ / åˆ é™¤æ ‡ç­¾
- **THEN** mutation è¯·æ±‚ä¸ç›´æŽ¥å‘é€ï¼ˆReact Query queue æ‹¦æˆªï¼‰
- **AND** é¡¶éƒ¨é»„è‰² Toast å¼¹å‡º `ç½‘ç»œå·²æ–­å¼€ï¼Œæ›´æ”¹å°†åœ¨é‡è¿žåŽåŒæ­¥`
- **AND** é‡è¿žæˆåŠŸåŽæ‰¹é‡é‡å‘ï¼ˆmutation queue drainï¼‰

### Requirement: REQ-TAGS-CRUD-01 â€” æ–°å»º / ç¼–è¾‘ / åˆ é™¤å¯¹è¯æ¡†

æ–°å»ºæ ‡ç­¾ã€ç¼–è¾‘æ ‡ç­¾ã€åˆ é™¤ç¡®è®¤ 3 ä¸ªå¯¹è¯æ¡†è¡Œä¸ºè§„èŒƒã€‚

#### Scenario: æ–°å»ºæ ‡ç­¾å¯¹è¯æ¡†å­—æ®µ

- **GIVEN** ç”¨æˆ·ç‚¹å‡» Toolbar `æ–°å»ºæ ‡ç­¾` æŒ‰é’®
- **WHEN** Dialog æ‰“å¼€
- **THEN** å­—æ®µï¼šåç§° (text, å¿…å¡«, 1-32 å­—ç¬¦) + ç»´åº¦ä¸‹æ‹‰ (select, å¿…å¡«) + é¢œè‰²æ‹¾å–å™¨ (color, é»˜è®¤ #22C55E) + æè¿° (textarea, 0-200 å­—ç¬¦) + å¿«æ·é”® (text, å¯é€‰, å•å­—æ¯)
- **AND** è¡¨å•åˆå§‹çŠ¶æ€ä¸ºç©º + é»˜è®¤é¢œè‰² + é»˜è®¤ç»´åº¦ï¼ˆSidebar å½“å‰é€‰ä¸­ç»´åº¦ï¼‰
- **AND** ã€Œä¿å­˜ã€æŒ‰é’®åˆå§‹ disabledï¼ˆåç§°æœªå¡«ï¼‰
- **AND** ç”¨æˆ·å¡«åç§°åŽ enabled

#### Scenario: æ–°å»ºæ ‡ç­¾æäº¤

- **GIVEN** ç”¨æˆ·å¡«åç§° + ç»´åº¦ + é¢œè‰² + æè¿°ï¼Œç‚¹å‡»ã€Œä¿å­˜ã€
- **WHEN** `POST /api/v1/tags` 200 å“åº”
- **THEN** Toast `æ–°å»ºæ ‡ç­¾æˆåŠŸ`
- **AND** å¯¹è¯æ¡†å…³é—­
- **AND** TagsTable é¡¶éƒ¨æ’å…¥æ–°è¡Œï¼ˆæŒ‰ created_at DESCï¼‰
- **AND** è¡Œ highlight 2s åŽæ¶ˆé€€ï¼ˆè§†è§‰ç¡®è®¤ï¼‰

#### Scenario: ç¼–è¾‘æ ‡ç­¾å¯¹è¯æ¡†å­—æ®µ

- **GIVEN** ç”¨æˆ·é€‰ä¸­æ ‡ç­¾ T + ç‚¹å‡»æ“ä½œåˆ—é“…ç¬”æŒ‰é’®
- **WHEN** EditDialog æ‰“å¼€
- **THEN** å­—æ®µé¢„å¡«ï¼šname=T.name, category_id=T.category_id, color=T.color, description=T.description, shortcut=T.shortcut
- **AND** scope=system æ ‡ç­¾çš„ã€Œç»´åº¦ã€ä¸‹æ‹‰ disabledï¼ˆä¸å¯æ”¹ç»´åº¦ â€” INV-TAG-01ï¼‰
- **AND** ã€Œä¿å­˜ã€æŒ‰é’®ç‚¹å‡»è§¦å‘ `PUT /api/v1/tags/T`

#### Scenario: ç¼–è¾‘ system æ ‡ç­¾æ‹’ç» scope å‡é™

- **GIVEN** æ ‡ç­¾ T.scope=system
- **WHEN** å®¢æˆ·ç«¯å°è¯• `PUT /api/v1/tags/T {scope: "user"}`
- **THEN** åŽç«¯æ ¡éªŒ `current.scope != requested.scope`
- **AND** å“åº” `403 Forbidden` + æ¶ˆæ¯ `"system æ ‡ç­¾ä¸å¯é™çº§ä¸º user"`
- **AND** scope å­—æ®µåœ¨ API schema ä¸­**ä¸å¯**é€šè¿‡ PUT ä¿®æ”¹ï¼ˆINV-TAG-01ï¼‰

#### Scenario: åˆ é™¤ç¡®è®¤å¯¹è¯æ¡†

- **GIVEN** ç”¨æˆ·ç‚¹å‡»æ“ä½œåˆ—åžƒåœ¾æ¡¶æŒ‰é’®
- **WHEN** DeleteDialog æ‰“å¼€
- **THEN** æ˜¾ç¤ºæ ‡ç­¾å + å…³è”èµ„äº§æ•° + ã€Œè¯¥æ ‡ç­¾è¢« N ä¸ªèµ„äº§å¼•ç”¨ï¼Œåˆ é™¤å°†çº§è”ç§»é™¤ã€è­¦å‘Š
- **AND** è­¦å‘Šä»…åœ¨ `asset_count > 0` æ—¶æ˜¾ç¤º
- **AND** ã€Œæˆ‘å·²çŸ¥æ™“æ­¤æ“ä½œä¸å¯æ’¤é”€ã€å¤é€‰æ¡†åˆå§‹æœªå‹¾é€‰ï¼Œã€Œåˆ é™¤ã€æŒ‰é’® disabled
- **AND** å‹¾é€‰åŽ enabled
- **AND** ç‚¹å‡»ã€Œåˆ é™¤ã€â†’ äºŒæ¬¡ç¡®è®¤ â†’ è°ƒç”¨ `DELETE /api/v1/tags/T`

### Requirement: REQ-TAGS-CAT-01 â€” åˆ†ç±»ç®¡ç†ï¼ˆå†…å»º + è‡ªå®šä¹‰ï¼‰

å†…å»ºç»´åº¦ï¼ˆsystem scopeï¼‰åªè¯»ï¼Œè‡ªå®šä¹‰ç»´åº¦ï¼ˆuser scopeï¼‰æ”¯æŒ CRUDã€‚

#### Scenario: å†…å»ºç»´åº¦å±•ç¤ºåªè¯»

- **GIVEN** `tag_categories` è¡¨å­˜åœ¨ 4 ä¸ª scope=system ç»´åº¦ï¼ˆé£Žæ ¼/ä¸»é¢˜/è´¨é‡/æ¥æºï¼‰
- **WHEN** Sidebar æ¸²æŸ“
- **THEN** 4 ç»´åº¦å‡æ˜¾ç¤º chevron + folder-open å›¾æ ‡ + æ ‡ç­¾è®¡æ•°
- **AND** system ç»´åº¦ä¸æ”¯æŒç¼–è¾‘/åˆ é™¤ï¼ˆhover ä¸æ˜¾ç¤ºé“…ç¬”/åžƒåœ¾æ¡¶æŒ‰é’® â€” INV-TAG-02ï¼‰
- **AND** ä»… owner=platform è§’è‰²çš„ API è°ƒç”¨å¯ä¿®æ”¹ system ç»´åº¦

#### Scenario: è‡ªå®šä¹‰ç»´åº¦åˆ›å»º

- **GIVEN** ç”¨æˆ·å³é”® Sidebar ç»´åº¦æ ‘åŒºåŸŸé€‰ã€Œæ–°å»ºåˆ†ç±»ã€
- **WHEN** Dialog æ‰“å¼€è¾“å…¥ `name=é¡¹ç›®A`
- **THEN** `POST /api/v1/tag-categories {name: "é¡¹ç›®A", scope: "user"}` è°ƒç”¨
- **AND** åŽç«¯å†™å…¥ tag_categories è¡Œï¼Œscope=user
- **AND** Sidebar ç»´åº¦æ ‘åº•éƒ¨è¿½åŠ  `é¡¹ç›®A` èŠ‚ç‚¹ï¼ˆç¼©è¿› + count=0ï¼‰
- **AND** TagsTable Toolbar ç»´åº¦ç­›é€‰ä¸‹æ‹‰è¿½åŠ  `é¡¹ç›®A`

#### Scenario: è‡ªå®šä¹‰ç»´åº¦é‡å‘½å

- **GIVEN** user è‡ªå®šä¹‰ç»´åº¦ D å­˜åœ¨
- **WHEN** hover D æ˜¾ç¤ºé“…ç¬” â†’ ç‚¹å‡» â†’ è¾“å…¥ `é¡¹ç›®B` ä¿å­˜
- **THEN** `PUT /api/v1/tag-categories/D {name: "é¡¹ç›®B"}` è°ƒç”¨
- **AND** Sidebar èŠ‚ç‚¹åç§°æ›´æ–°
- **AND** **ä¸**çº§è”ä¿®æ”¹å·²å­˜åœ¨æ ‡ç­¾ï¼ˆINV-TAG-05ï¼šç»´åº¦åå˜æ›´ä¸å½±å“ tag.nameï¼‰

#### Scenario: è‡ªå®šä¹‰ç»´åº¦åˆ é™¤çº§è”

- **GIVEN** user ç»´åº¦ D å« 3 ä¸ªæ ‡ç­¾ + 12 ä¸ªèµ„äº§å…³è”
- **WHEN** ç”¨æˆ·å³é”® D â†’ åˆ é™¤ â†’ äºŒæ¬¡ç¡®è®¤
- **THEN** è­¦ç¤ºå¯¹è¯æ¡† `è¯¥ç»´åº¦å« 3 ä¸ªæ ‡ç­¾ / 12 ä¸ªèµ„äº§å…³è”ï¼Œåˆ é™¤å°†çº§è”æ¸…ç†`
- **AND** å‹¾é€‰ç¡®è®¤åŽè°ƒç”¨ `DELETE /api/v1/tag-categories/D`
- **AND** åŽç«¯äº‹åŠ¡å†…ï¼š`DELETE FROM asset_tags WHERE tag_id IN (å­æŸ¥è¯¢)` + `DELETE FROM tags WHERE category_id=D` + `DELETE FROM tag_categories WHERE id=D`
- **AND** Sidebar èŠ‚ç‚¹ç§»é™¤
- **AND** TagsTable æ ‡ç­¾åˆ—è¡¨åˆ·æ–°

#### Scenario: é‡åç»´åº¦æ‹’ç»ï¼ˆåŒ scope å†…ï¼‰

- **GIVEN** user ç»´åº¦ `é¡¹ç›®A` å·²å­˜åœ¨ï¼ˆcategory_id=5, scope=userï¼‰
- **AND** å½“å‰ session ä¸æŒæœ‰ platform role
- **WHEN** å°è¯• `POST /api/v1/tag-categories {name: "é¡¹ç›®A", scope: "user"}`
- **THEN** å“åº” `409 Conflict` + æ¶ˆæ¯ `"ç»´åº¦ 'é¡¹ç›®A' å·²å­˜åœ¨"`
- **AND** SQL UNIQUE çº¦æŸè§¦å‘ï¼ˆ`UNIQUE(scope, name)`ï¼‰
- **AND** Sidebar ä¸æ–°å¢žèŠ‚ç‚¹ + TagsTable ç»´åº¦ç­›é€‰ä¸‹æ‹‰ä¸å˜

### Requirement: REQ-TAGS-COLOR-01 â€” æ ‡ç­¾é¢œè‰²ä¸Žå›¾æ ‡ç³»ç»Ÿ

æ¯ä¸ªæ ‡ç­¾æ”¯æŒè‡ªå®šä¹‰é¢œè‰²ï¼ˆHEXï¼‰ï¼Œé¢œè‰²ç”¨äºŽ chip èƒŒæ™¯ + å­—è‰²å¯¹æ¯”ï¼Œç³»ç»Ÿé¢„ç½® 16 è‰²çŽ¯ä¾›å¿«æ·é€‰æ‹©ã€‚

#### Scenario: é¢œè‰²æ‹¾å–å™¨é¢„ç½® 16 è‰²

- **GIVEN** ç”¨æˆ·æ‰“å¼€æ–°å»º / ç¼–è¾‘æ ‡ç­¾å¯¹è¯æ¡†
- **WHEN** ç‚¹å‡»é¢œè‰²æ‹¾å–å™¨å±•å¼€é¢æ¿
- **THEN** æ˜¾ç¤º 16 è‰²çŽ¯ï¼ˆè“/ç»¿/çº¢/æ©™/ç´«/é’/ç²‰/ç° ç³»åˆ—å„ 2 é˜´å½±ï¼‰
- **AND** å½“å‰é€‰ä¸­è‰²æ·»åŠ  `ring-2 ring-primary` é«˜äº®
- **AND** è‰²çŽ¯ä¸‹æ–¹æœ‰ã€Œè‡ªå®šä¹‰ã€å…¥å£è§¦å‘åŽŸç”Ÿ `<input type="color">`

#### Scenario: é¢œè‰²å¯¹æ¯”åº¦è®¡ç®—ï¼ˆWCAG AAï¼‰

- **GIVEN** æ ‡ç­¾ color = ç”¨æˆ·é€‰å®š HEX
- **WHEN** chip æ¸²æŸ“
- **THEN** å­—è‰²æ ¹æ®èƒŒæ™¯äº®åº¦è‡ªåŠ¨é€‰ `ç™½` æˆ– `é»‘`ï¼ˆWCAG AA å¯¹æ¯”åº¦ â‰¥4.5ï¼‰
- **AND** æµ…èƒŒæ™¯ï¼ˆäº®åº¦ > 0.6ï¼‰â†’ å­—è‰² `#020617` æ·±è‰²
- **AND** æ·±èƒŒæ™¯ï¼ˆäº®åº¦ â‰¤ 0.6ï¼‰â†’ å­—è‰² `#E2E8F0` æµ…è‰²
- **AND** åŒæ—¶ alpha 0.1 èƒŒæ™¯è®© chip ä¸åˆºçœ¼ï¼ˆ`rgba(HEX, 0.1)`ï¼‰

#### Scenario: é¢œè‰²æ ¼å¼æ ¡éªŒ

- **GIVEN** å®¢æˆ·ç«¯å‘é€ `POST /api/v1/tags {color: "not-a-hex"}`
- **WHEN** handler æ ¡éªŒ
- **THEN** æ­£åˆ™ `^#[0-9A-Fa-f]{6}$` ä¸åŒ¹é…
- **AND** å“åº” `400` + æ¶ˆæ¯ `"color å¿…é¡»ä¸º #RRGGBB æ ¼å¼"`

#### Scenario: é¢œè‰²ç¼ºå¤±é»˜è®¤å¡«å……

- **GIVEN** API è°ƒç”¨æœªä¼  color å­—æ®µ
- **WHEN** handler é»˜è®¤å€¼ç”Ÿæ•ˆ
- **THEN** é»˜è®¤ `#22C55E`ï¼ˆå“ç‰Œç»¿ â€” `--aigc-primary`ï¼‰
- **AND** ä¸ä¼šå†™å…¥ `null`

### Requirement: REQ-TAGS-SEARCH-01 â€” æ ‡ç­¾æœç´¢ + è‡ªåŠ¨è¡¥å…¨

Toolbar æœç´¢æ¡†æ”¯æŒæŒ‰ name æ¨¡ç³ŠåŒ¹é… + è‡ªåŠ¨è¡¥å…¨å»ºè®®ï¼ˆæœ€å¤š 8 æ¡ï¼‰ã€‚

#### Scenario: æœç´¢ 200ms é˜²æŠ–

- **GIVEN** Toolbar æœç´¢æ¡† focus
- **WHEN** ç”¨æˆ·è¿žç»­é”®å…¥ `å†™` `å®ž`
- **THEN** æ¯æ¬¡é”®å…¥é‡ç½® 200ms é˜²æŠ– timer
- **AND** 200ms é™é»˜åŽå‘èµ· `GET /api/v1/tags?search=å†™å®ž`
- **AND** é˜²æŠ–æœŸé—´ä¸å‘èµ·è¯·æ±‚ï¼ˆé¿å…é«˜é¢‘ï¼‰

#### Scenario: è‡ªåŠ¨è¡¥å…¨ä¸‹æ‹‰

- **GIVEN** æœç´¢æ¡†è¾“å…¥ `ä¸»` è¿”å›ž 8 æ¡å»ºè®®ï¼ˆä¸»è§’/ä¸»è§‚/ä¸»é¡µ/ä¸»ä»»/ä¸»æµ/ä¸»æ¡ˆ/ä¸»å›¾/ä¸»å¯¼ï¼‰
- **WHEN** æ¸²æŸ“ä¸‹æ‹‰
- **THEN** æŒ‰ tag.å…³è”èµ„äº§æ•° DESC æŽ’åº
- **AND** æ¯è¡Œï¼šå½©è‰² chip + tag.name + `N èµ„äº§` å‰¯æ–‡æœ¬
- **AND** é«˜äº®åŒ¹é…å­ä¸²ï¼ˆ`<mark>` åŒ…è£¹åŒ¹é…å­—ç¬¦ï¼‰

#### Scenario: å»ºè®®é¡¹é€‰æ‹©

- **GIVEN** ç”¨æˆ·åœ¨æœç´¢æ¡† input
- **WHEN** æŒ‰ â†“ ç®­å¤´é€‰ä¸­ç¬¬ 2 é¡¹
- **AND** æŒ‰ Enter
- **THEN** æœç´¢æ¡† value å¡«å……è¯¥é¡¹ `tag.name`
- **AND** TagsTable è¿‡æ»¤ä¸ºè¯¥é¡¹
- **AND** ä¸‹æ‹‰å…³é—­

#### Scenario: æ— åŒ¹é…å›žé€€

- **GIVEN** æœç´¢ `xxxxyz` æ— åŒ¹é…
- **WHEN** ä¸‹æ‹‰æ¸²æŸ“
- **THEN** æ˜¾ç¤º `æ— åŒ¹é…æ ‡ç­¾`
- **AND** æ˜¾ç¤ºæ¬¡è¦æ–‡æ¡ˆ `æŒ‰ Enter åˆ›å»ºæ–°æ ‡ç­¾ã€Œxxxxyzã€`
- **AND** æŒ‰ Enter â†’ æ‰“å¼€æ–°å»ºæ ‡ç­¾å¯¹è¯æ¡†ï¼ˆname é¢„å¡«ï¼‰

#### Scenario: æœç´¢æ¡†æ¸…ç©º

- **GIVEN** æœç´¢æ¡†å·²è¾“å…¥ã€Œå†™å®žã€
- **WHEN** ç”¨æˆ·ç‚¹å‡» `Ã—` æ¸…ç©ºæŒ‰é’®ï¼ˆæˆ–æŒ‰ Escï¼‰
- **THEN** input.value = ''
- **AND** TagsTable æ¢å¤æœªè¿‡æ»¤çŠ¶æ€ï¼ˆå±•ç¤ºæ‰€æœ‰æ ‡ç­¾ï¼‰

### Requirement: REQ-TAGS-ASSIGN-01 â€” èµ„äº§æ‰¹é‡æ‰“æ ‡ / ç§»é™¤ / åˆå¹¶

`BatchTagDialog` æ”¯æŒå¯¹ 1 ä¸ªæˆ–å¤šä¸ªèµ„äº§æ‰¹é‡æ‰“æ ‡ / ç§»é™¤ / åˆå¹¶é‡å¤æ ‡ç­¾ 3 ç±»æ“ä½œã€‚

#### Scenario: æ‰¹é‡æ‰“æ ‡å…¥å£

- **GIVEN** AssetsView å¤šé€‰ 12 ä¸ªèµ„äº§
- **WHEN** Toolbar å‡ºçŽ° `æ‰¹é‡æ ‡è®°` æŒ‰é’® + ç”¨æˆ·ç‚¹å‡»
- **THEN** `BatchTagDialog` æ‰“å¼€
- **AND** æ˜¾ç¤ºå·²é€‰èµ„äº§æ•° `12 ä¸ªèµ„äº§` + æ“ä½œ Tabï¼ˆæ‰“æ ‡ / ç§»é™¤ / åˆå¹¶ï¼‰
- **AND** é»˜è®¤èšç„¦ã€Œæ‰“æ ‡ã€Tab

#### Scenario: æ‰¹é‡æ‰“æ ‡æäº¤

- **GIVEN** ç”¨æˆ·åœ¨æ‰“æ ‡ Tab é€‰ç»´åº¦ + æ ‡ç­¾ï¼ˆæˆ–æœç´¢æ–°å¢žï¼‰
- **WHEN** ç‚¹å‡»ã€Œåº”ç”¨ã€
- **THEN** å¾ªçŽ¯ `POST /api/v1/assets/{id}/tags {tag_ids: [...]}`
- **AND** 12 æ¬¡è¯·æ±‚å¹¶å‘ï¼ˆFuture::join_allï¼‰
- **AND** å…¨éƒ¨æˆåŠŸåŽ Toast `å·²ä¸º 12 ä¸ªèµ„äº§æ·»åŠ æ ‡ç­¾ã€Œå†™å®žã€`
- **AND** éƒ¨åˆ†å¤±è´¥ â†’ Toast `æˆåŠŸ 10 / å¤±è´¥ 2ï¼Œè¯¦è§æ—¥å¿—`
- **AND** å¤±è´¥è¡Œå†™å…¥ BottomPanel æ—¥å¿— `[WARN] asset_0842: 409 Conflict`

#### Scenario: æ‰¹é‡ç§»é™¤æ ‡ç­¾

- **GIVEN** AssetsView 12 ä¸ªèµ„äº§å„å« tag T1 + T2
- **WHEN** ç§»é™¤ Tab é€‰ T1 + T2 + ç‚¹å‡»ã€Œåº”ç”¨ã€
- **THEN** å¾ªçŽ¯ `DELETE /api/v1/assets/{id}/tags {tag_ids: ["T1", "T2"]}`
- **AND** å…¨éƒ¨æˆåŠŸ Toast `å·²ä»Ž 12 ä¸ªèµ„äº§ç§»é™¤ 24 ä¸ªå…³è”`

#### Scenario: æ ‡ç­¾åˆå¹¶å…¥å£ä¸Žæç¤º

- **GIVEN** TagsView æ£€æµ‹åˆ°ä¸¤ä¸ªæ ‡ç­¾ `name=å†™å®ž` ä¸Ž `name=å†™å¯¦` è§†ä¸ºè¿‘ä¼¼ï¼ˆç¼–è¾‘è·ç¦» â‰¤2 / åŒæ‹¼éŸ³ï¼‰
- **WHEN** Sidebar æˆ– Table è¡Œ hover æ˜¾ç¤ºã€Œå»ºè®®åˆå¹¶ã€å¾½ç« 
- **AND** ç”¨æˆ·ç‚¹å‡»è¯¥å¾½ç« 
- **THEN** `MergeTagDialog` æ‰“å¼€ï¼šæºæ ‡ç­¾ A + ç›®æ ‡æ ‡ç­¾ Bï¼ˆä¸‹æ‹‰é€‰æ‹©ï¼‰
- **AND** æç¤º `åˆå¹¶åŽ A å°†è¢«åˆ é™¤ï¼ŒA çš„æ‰€æœ‰èµ„äº§å…³è”å°†è¿ç§»åˆ° B`

#### Scenario: åˆå¹¶æäº¤

- **GIVEN** ç”¨æˆ·é€‰ A=`å†™å¯¦` B=`å†™å®ž` ç‚¹å‡»ã€Œåˆå¹¶ã€
- **WHEN** è°ƒç”¨ `POST /api/v1/tags/{A}/merge {target_id: B}`
- **THEN** åŽç«¯äº‹åŠ¡å†…ï¼š`UPDATE asset_tags SET tag_id=B WHERE tag_id=A` + `DELETE FROM tags WHERE id=A`
- **AND** å“åº” `200` + `{migrated_asset_tags: 12, deleted_source: true}`
- **AND** TagsTable è¡Œ A ç§»é™¤ + B å…³è”èµ„äº§æ•° +12
- **AND** SSE æŽ¨é€ `tags:changed` äº‹ä»¶ + RightPanel è‡ªåŠ¨åˆ‡åˆ° B

#### Scenario: åˆå¹¶å†²çªï¼ˆåŒæ—¶åˆå¹¶ç›¸åŒæºï¼‰

- **GIVEN** æ ‡ç­¾ A æ­£åœ¨è¢«åˆå¹¶ä¸­ï¼ˆå‰æ¬¡è¯·æ±‚æœªå®Œæˆï¼‰
- **WHEN** ç”¨æˆ·å†æ¬¡ç‚¹å‡»åˆå¹¶è§¦å‘è¯·æ±‚
- **THEN** åŽç«¯æ£€æµ‹ A å·² `deleted_at != NULL` æˆ– `version` å†²çª
- **AND** å“åº” `409 Conflict` + æ¶ˆæ¯ `"æ ‡ç­¾ 'å†™å¯¦' å·²è¢«åˆå¹¶æˆ–åˆ é™¤"`
- **AND** å‰ç«¯ Toast æç¤º + è‡ªåŠ¨ reload TagsTable

### Requirement: REQ-TAGS-PERSIST-01 â€” å‰ç«¯æŒä¹…åŒ–ä¸Žé…ç½®é»˜è®¤å€¼

`tagStore` + `tagsFilterStore` (ç­›é€‰æ¡ä»¶) + `tagsBatchStore` (æ‰¹é‡å¯¹è¯æ¡†æ€) ä¸‰ä¸ª Zustand store çš„æŒä¹…åŒ–è¾¹ç•Œã€‚

#### Scenario: tagStore æŒä¹…åŒ–å­—æ®µ

- **GIVEN** Zustand persist ä¸­é—´ä»¶å¯ç”¨
- **WHEN** store å†™å…¥å˜æ›´
- **THEN** æŒä¹…åŒ–å­—æ®µï¼š`expandedDimIds`, `activeTab`, `selectedDimFilterId`, `searchKeyword`
- **AND** æŒä¹…åŒ–å­—æ®µååºåˆ—åŒ–æ—¶ `Set` è½¬æ¢ä¸º Arrayï¼ˆJSON å…¼å®¹ï¼‰
- **AND** localStorage key = `aigc-tags-store-v1`

#### Scenario: tagsFilterStore æŒä¹…åŒ–

- **GIVEN** ç”¨æˆ·è®¾ç½®ç­›é€‰ï¼šç»´åº¦ = é£Žæ ¼ï¼Œå…³è”èµ„äº§ â‰¥ 10ï¼Œè‡ªåŠ¨è§„åˆ™ â‰¥ 1
- **WHEN** çŠ¶æ€å˜æ›´
- **THEN** ç­›é€‰æ¡ä»¶å†™å…¥ localStorage
- **AND** ä¸‹æ¬¡è®¿é—® `/tags` æ¢å¤ç­›é€‰
- **AND** localStorage key = `aigc-tags-filter-v1`

#### Scenario: tagsBatchStore ä¸æŒä¹…åŒ–

- **GIVEN** æ‰¹é‡å¯¹è¯æ¡†ä¸´æ—¶æ€ï¼ˆå·²é€‰èµ„äº§ ID åˆ—è¡¨ã€å½“å‰ Tabï¼‰
- **WHEN** é¡µé¢åˆ·æ–°
- **THEN** çŠ¶æ€**ä¸**æŒä¹…åŒ–ï¼ˆæ¯æ¬¡ä»Ž AssetsView é‡æ–°æ‰“å¼€ï¼‰
- **AND** é˜²æ­¢è·¨é¡µé¢æ±¡æŸ“

#### Scenario: é…ç½®é»˜è®¤å€¼åŠ è½½

- **GIVEN** é¦–æ¬¡è®¿é—® `/tags`
- **WHEN** æ—  localStorage æ•°æ®
- **THEN** `tagStore.expandedDimIds = new Set(['dim-style', 'dim-theme'])`ï¼ˆé»˜è®¤å±•å¼€ 2 ä¸ªé«˜é¢‘ç»´åº¦ï¼‰
- **AND** `tagStore.activeTab = 'dimension'`
- **AND** `tagsFilterStore.dimFilter = 'all'`ï¼ˆå…¨éƒ¨ç»´åº¦ï¼‰
- **AND** `tagsFilterStore.assetCountMin = 0`
- **AND** `tagsFilterStore.ruleCountMin = 0`

#### Scenario: ç‰ˆæœ¬å‡çº§è¿ç§»

- **GIVEN** localStorage å­˜åœ¨ `aigc-tags-store-v1` ä½†æ—  `v2` å­—æ®µ
- **WHEN** åº”ç”¨å¯åŠ¨åŠ è½½ store
- **THEN** Zustand persist è°ƒç”¨ `migrate` å‡½æ•°
- **AND** v1 â†’ v2 è¿ç§»ï¼šè‹¥ `selectedTagId` å­—æ®µå­˜åœ¨åˆ™æ¸…é™¤ï¼ˆv2 ä¸æŒä¹…åŒ–æ­¤å­—æ®µï¼‰
- **AND** version å­—æ®µç”± `1` æ›´æ–°ä¸º `2`

### Requirement: REQ-TAGS-BE-03 â€” è‡ªåŠ¨è§„åˆ™å¼•æ“Žä¸Žå¼‚æ­¥æ‰§è¡Œ

`POST /api/v1/tag-rules` + åŽå° worker å¼‚æ­¥è§¦å‘ï¼Œç¡®ä¿ UI ä¸å¡é¡¿ã€‚

#### Scenario: æ–°å»ºè§„åˆ™ 200 OK ç«‹å³è¿”å›ž

- **GIVEN** å®¢æˆ·ç«¯ `POST /api/v1/tag-rules {matcher_type: "file_path_regex", matcher_value: "realistic_\\w+", action: "add_tag", tag_target: "å†™å®ž"}`
- **WHEN** handler å†™å…¥ `tag_rules` è¡¨
- **THEN** å“åº” `200` + è§„åˆ™å¯¹è±¡ï¼ˆå« `id`, `enabled: true`, `created_at`ï¼‰
- **AND** åŽå° `tokio::spawn` å¼‚æ­¥è§¦å‘è§„åˆ™æ‰«æï¼ˆä¸é˜»å¡žå“åº”ï¼‰

#### Scenario: è§„åˆ™åŒ¹é…å‘½ä¸­æ‰“æ ‡

- **GIVEN** æ‰«æå™¨å‘çŽ°æ–°èµ„äº§ `path = /library/realistic_portrait_001.png`
- **AND** è§„åˆ™ R matcher=`file_path_regex`, value=`realistic_\\w+`
- **WHEN** worker æ‰«æ
- **THEN** æ­£åˆ™åŒ¹é…æˆåŠŸ
- **AND** `INSERT INTO asset_tags(asset_id, tag_id, source) VALUES (asset_id, tag_id, 'auto_rule')` æ‰§è¡Œ
- **AND** TagsTable ä¸ç«‹å³åˆ·æ–°ï¼ˆé¿å…é¢‘ç¹ re-renderï¼‰ï¼Œç”± SSE `tags:changed` äº‹ä»¶å»¶è¿Ÿ 500ms æ‰¹é‡æŽ¨é€

#### Scenario: è§„åˆ™å†²çªæŒ‰ä¼˜å…ˆçº§ä»²è£

- **GIVEN** ä¸¤ä¸ªè§„åˆ™ R1ï¼ˆpriority=10ï¼Œtag=åŠ¨æ¼«ï¼‰R2ï¼ˆpriority=20ï¼Œtag=èµ›åšæœ‹å…‹ï¼‰åŒæ—¶å‘½ä¸­ asset_0842
- **WHEN** worker æ£€æµ‹åˆ°å†²çª
- **THEN** é€‰ priority æœ€é«˜è€…ï¼ˆR2=èµ›åšæœ‹å…‹ï¼‰
- **AND** å†™å…¥ BottomPanel æ—¥å¿— `[WARN] è§„åˆ™å†²çª: ã€ŒåŠ¨æ¼«ã€ä¸Žã€Œèµ›åšæœ‹å…‹ã€åŒæ—¶åŒ¹é… asset_0842.png â€” å·²æŒ‰ä¼˜å…ˆçº§ä¿ç•™ã€Œèµ›åšæœ‹å…‹ã€`
- **AND** ä»…é«˜ä¼˜å…ˆçº§è§„åˆ™æ‰“æ ‡

#### Scenario: è§„åˆ™ç¦ç”¨ç«‹å³ç”Ÿæ•ˆ

- **GIVEN** è§„åˆ™ R enabled
- **WHEN** ç”¨æˆ· `PATCH /api/v1/tag-rules/R {enabled: false}`
- **THEN** åŽç«¯å†™å…¥ + ç«‹å³ä»Ž in-memory `rule_engine.active_rules` é›†åˆç§»é™¤
- **AND** åŽç»­æ‰«æä¸å†è§¦å‘è¯¥è§„åˆ™

#### Scenario: è§„åˆ™åˆ é™¤çº§è”æ¸…ç†

- **GIVEN** è§„åˆ™ R å·²è¢« 3 ä¸ª asset_tags.source=auto_rule å¼•ç”¨
- **WHEN** ç”¨æˆ· `DELETE /api/v1/tag-rules/R`
- **THEN** äº‹åŠ¡å†…ï¼š`UPDATE asset_tags SET tag_id=NULL WHERE tag_id IN (...source=auto_rule...)` æˆ–ä¿ç•™ï¼Ÿå†³ç­–ï¼šä¿ç•™ asset_tags.source='auto_rule' å…³è”ä½†åŠ  `rule_deleted_at` æ ‡è®°
- **AND** å“åº” `200` + `{deleted_rule: 1, marked_orphan_asset_tags: 3}`

#### Scenario: è§„åˆ™å¯ç”¨ SSE æŽ¨é€ç»“æžœ

- **GIVEN** ç”¨æˆ·åœ¨ TagsView æ“ä½œè§„åˆ™ R
- **WHEN** åŽç«¯è§¦å‘ `sse.emit("tags:changed", {rule_id: R, action: "triggered", affected: 12})`
- **THEN** å‰ç«¯æ”¶åˆ°äº‹ä»¶
- **AND** TagsTable è¡Œ `å…³è”èµ„äº§` åˆ—æ•°å­— +12ï¼ˆä¹è§‚æ›´æ–°ï¼‰
- **AND** BottomPanel æ—¥å¿—è¿½åŠ  `[RULE] è§„åˆ™ R è§¦å‘: 12 ä¸ªèµ„äº§å‘½ä¸­`

---

## 5. Invariantsï¼ˆå¼ºåŒ–è¡¥å……ï¼‰

> æ—¢æœ‰ INV-TAG-01/02/03 + åŸºäºŽåŽŸåž‹åæŽ¨å¼ºåŒ–ã€‚

| ID | æè¿° | èŒƒç•´ |
|----|------|------|
| **INV-TAG-04** | åˆ é™¤è¢«å¼•ç”¨æ ‡ç­¾å¿…é¡»äºŒæ¬¡ç¡®è®¤ï¼ˆå¤é€‰æ¡†ã€Œæˆ‘å·²çŸ¥æ™“æ­¤æ“ä½œä¸å¯æ’¤é”€ã€+ è­¦ç¤ºå¯¹è¯æ¡†æ˜¾ç¤ºå…³è”èµ„äº§æ•°ï¼‰â€” é˜²è¯¯åˆ çº§è”æ“ä½œ | FE |
| **INV-TAG-05** | ç»´åº¦é‡å‘½åï¼ˆscope=userï¼‰ä¸çº§è”ä¿®æ”¹ tag.name â€” ç»´åº¦æ ‡ç­¾è§£è€¦ | BE |
| **INV-TAG-06** | é¢œè‰²æ ¼å¼ä¸¥æ ¼ `^#[0-9A-Fa-f]{6}$` â€” éž HEX æ‹’ç»å†™å…¥ | BE |
| **INV-TAG-07** | `tagStore.expandedDimIds` æŒä¹…åŒ–ä¸º Array è€Œéž Setï¼ˆJSON ä¸æ”¯æŒ Setï¼‰â€” Zustand persist åºåˆ—åŒ–çº¦æŸ | FE |
| **INV-TAG-08** | æ ‡ç­¾åˆå¹¶äº‹åŠ¡å¿…é¡»åŽŸå­æ‰§è¡Œï¼ˆUPDATE asset_tags + DELETE source åœ¨åŒä¸€äº‹åŠ¡ï¼‰â€” ä¸­é€”å¤±è´¥å›žæ»š | BE |
| **INV-TAG-09** | è§„åˆ™å†²çªæ—¶æŒ‰ priority DESC + rule_id ASC ä»²è£ï¼Œç›¸åŒ priority ä¸é‡å¤æ‰“æ ‡ | BE |
| **INV-TAG-10** | æœç´¢æ¡† 200ms é˜²æŠ–æœŸé—´ä¸å‘èµ·è¯·æ±‚ï¼Œé¿å…é«˜é¢‘æŠ–åŠ¨ | FE |
| **INV-TAG-11** | è‡ªåŠ¨è§„åˆ™ worker å¼‚æ­¥ `tokio::spawn` æ‰§è¡Œï¼Œä¸é˜»å¡ž HTTP å“åº”ï¼ˆP95 < 100msï¼‰ | BE |
| **INV-TAG-12** | `localStorage` key å‰ç¼€ç»Ÿä¸€ `aigc-tags-*`ï¼ˆä¸Žå…¨å±€å‘½åç©ºé—´ä¸€è‡´ï¼‰ | FE |
| **INV-TAG-13** | æ ‡ç­¾åˆ é™¤ / é‡å‘½å / åˆå¹¶æ“ä½œé€šè¿‡ SSE `tags:changed` äº‹ä»¶å¹¿æ’­ï¼Œå¤šè§†å›¾å®žæ—¶åŒæ­¥ | FE+BE |

---

## 6. E2E Checklistï¼ˆå¼ºåŒ–è¡¥å……ï¼‰

- [ ] Playwright: ç»´åº¦æ ‘æŠ˜å /å±•å¼€ + Sidebar é€‰ä¸­æ€ + ä¸‰æ è”åŠ¨
- [ ] Playwright: æ–°å»ºæ ‡ç­¾å¯¹è¯æ¡†å­—æ®µæ ¡éªŒ + é¢œè‰²æ‹¾å– + æäº¤ â†’ TagsTable å®žæ—¶æ’å…¥
- [ ] Playwright: ç¼–è¾‘ system æ ‡ç­¾å¯¹è¯æ¡†ç»´åº¦ä¸‹æ‹‰ disabled
- [ ] Playwright: åˆ é™¤å¯¹è¯æ¡†è­¦ç¤ºæ–‡æ¡ˆ + å¤é€‰æ¡†æœªå‹¾é€‰æ—¶æŒ‰é’® disabled
- [ ] Playwright: æœç´¢æ¡† 200ms é˜²æŠ– + è‡ªåŠ¨è¡¥å…¨ä¸‹æ‹‰ + é«˜äº®åŒ¹é…
- [ ] Playwright: æ‰¹é‡æ‰“æ ‡å¯¹è¯æ¡† + 12 ä¸ªèµ„äº§å¹¶å‘è¯·æ±‚ + éƒ¨åˆ†å¤±è´¥ Toast
- [ ] Playwright: æ ‡ç­¾åˆå¹¶å¯¹è¯æ¡† + UPDATE + DELETE + B å…³è”èµ„äº§æ•° +12
- [ ] Playwright: å…³è”èµ„äº§é¢„è§ˆ 4 ç¼©ç•¥å›¾ + ç¬¬ 4 å¼  `+N` å¾½ç« 
- [ ] Playwright: è‡ªåŠ¨è§„åˆ™è§¦å‘ BottomPanel æ—¥å¿—è¿½åŠ  + RightPanel è§„åˆ™åˆ—è¡¨åŒæ­¥
- [ ] æ€§èƒ½ï¼š10 ä¸‡èµ„äº§ Ã— 8 ç»´åº¦ç­›é€‰ p95 <100ms
- [ ] æ€§èƒ½ï¼šæ ‡ç­¾ CRUD mutation P95 < 200msï¼ˆå« SSE å¹¿æ’­å»¶è¿Ÿï¼‰
- [ ] è§†è§‰ï¼š`docs/verifications/tauri/01-02-tag-system.png`ï¼ˆâ‰¥5000 bytes + 7 å¤©æ´»è·ƒæ€§ï¼‰
