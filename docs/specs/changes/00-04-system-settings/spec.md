---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: æœ¬ change å·²å®Œæˆ V10 ç®€åŒ–è¿ç§»ï¼ŒAI é‡æ–°è¿›å…¥æ—¶æŒ‰ Trae /spec â†’ Spec-Enhancer èµ° 5 é˜¶æ®µ
---

# 00-04-system-settings â€” Spec

> **çŠ¶æ€**: ðŸŸ¢ review
> **ç”Ÿæ•ˆæ—¥æœŸ**: 2026-07-24
> **å†³ç­–ä¾èµ–**: [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030)
> **Capabilities**: 5ï¼ˆKV CRUD / useAppConfigStore æŒä¹…åŒ– / SystemSettingsPage / agent LLM schema / è·¨æ ‡ç­¾é¡µåŒæ­¥ï¼‰

## Requirements

### Requirement: REQ-1 â€” system_settings è¡¨ KV CRUD ç«¯ç‚¹

æä¾›è¿è¡Œæ—¶ KV é…ç½®çš„ REST æŽ¥å£ï¼Œåº•å±‚è¯»å†™ `system_settings` è¡¨ï¼ˆmigration 012 å·²å»ºï¼‰ã€‚

| ç«¯ç‚¹ | æ–¹æ³• | è¡Œä¸º |
|------|------|------|
| `/api/v1/config/{key}` | GET | è¿”å›žå•æ¡ `{key, value}`ï¼Œæ—  key è¿”å›ž 404 `{error: "not_found"}` |
| `/api/v1/config/{key}` | PUT | upsertï¼Œbody `{value: "..."}`ï¼ˆvalue å¿…é¡»æ˜¯åˆæ³• JSON å­—ç¬¦ä¸²ï¼‰ |
| `/api/v1/config/{key}` | DELETE | åˆ é™¤å•æ¡ï¼Œå¹‚ç­‰ |
| `/api/v1/config/bulk` | POST | body `{items: [{key, value}]}`ï¼Œå…¨éƒ¨æˆåŠŸæˆ–å…¨éƒ¨å›žæ»šï¼ˆäº‹åŠ¡ï¼‰ |

#### Scenario: PUT å•æ¡é…ç½® + GET å›žè¯»ä¸€è‡´

- **Given** `system_settings` è¡¨ä¸ºç©º
- **When** `PUT /api/v1/config/ui.theme` body `{"value": "\"dark\""}`
- **Then** è¿”å›ž 200ï¼Œ`GET /api/v1/config/ui.theme` è¿”å›ž `{"key": "ui.theme", "value": "\"dark\""}`

#### Scenario: GET ä¸å­˜åœ¨çš„ key è¿”å›ž 404

- **Given** `system_settings` è¡¨æ—  `no.such.key`
- **When** `GET /api/v1/config/no.such.key`
- **Then** è¿”å›ž 404 `{"error": "not_found"}`

#### Scenario: PUT éžæ³• JSON value è¿”å›ž 400

- **Given** ä»»æ„çŠ¶æ€
- **When** `PUT /api/v1/config/bad.key` body `{"value": "{invalid json}"}`
- **Then** è¿”å›ž 400 `{"error": "invalid_json", "detail": "..."}`

#### Scenario: bulk å†™å…¥åŽŸå­æ€§ï¼ˆäº‹åŠ¡ï¼‰

- **Given** ç©ºè¡¨
- **When** `POST /api/v1/config/bulk` body `{"items": [{"key":"a","value":"\"1\""}, {"key":"b","value":"\"2\""}, {"key":"c","value":"\"3\""}]}`
- **Then** è¿”å›ž 200ï¼Œ3 æ¡å…¨éƒ¨å†™å…¥ï¼›è‹¥ä»»ä¸€ value éžæ³•åˆ™å…¨éƒ¨å›žæ»šï¼Œ0 æ¡å†™å…¥

---

### Requirement: REQ-2 â€” agent LLM é»˜è®¤é¡¹ schema

`system_settings` è‡³å°‘æ”¯æŒä»¥ä¸‹é”®ï¼Œagent å¯åŠ¨/é‡è¿žæ—¶è¯»å–ï¼š

| Key | ç±»åž‹ | çº¦æŸ |
|-----|------|------|
| `agent.default_model` | string | å¯é€‰å€¼ç”± `ai_service_configs.refresh_models` è¿”å›žçš„ model åˆ—è¡¨é™å®š |
| `agent.default_provider` | int (å¤–é”®) | å¯¹åº” `ai_service_configs.id` |
| `agent.system_prompt_suffix` | string | ç©ºå­—ç¬¦ä¸² = ä¸æ³¨å…¥ï¼›éžç©ºæ—¶è¿½åŠ åˆ° agent system_prompt æœ«å°¾ |

#### Scenario: agent é‡è¿žåŽè¯»å–æ–°é»˜è®¤å€¼

- **Given** `agent.default_model` = `"gpt-4o"`ï¼Œagent å·²è¿žæŽ¥
- **When** `PUT /api/v1/config/agent.default_model` body `{"value": "\"claude-sonnet-4\""}`
- **Then** agent ä¸‹æ¬¡é‡è¿žï¼ˆæˆ– reconnect ä¿¡å·ï¼‰åŽï¼Œsystem_prompt ä½¿ç”¨ `claude-sonnet-4`ï¼Œæ— éœ€é‡å¯ Python sidecar

#### Scenario: system_prompt_suffix æ³¨å…¥

- **Given** `agent.system_prompt_suffix` = `"\nä¼˜å…ˆä½¿ç”¨ä¸­æ–‡å›žç­”"`
- **When** agent å¯åŠ¨/é‡è¿ž
- **Then** agent çš„ system_prompt æœ«å°¾ï¼ˆæ‰€æœ‰ç³»ç»ŸæŒ‡ä»¤ä¹‹åŽï¼‰åŒ…å« `ä¼˜å…ˆä½¿ç”¨ä¸­æ–‡å›žç­”`

---

### Requirement: REQ-3 â€” SystemSettingsPage å…¥å£ + åˆ†ç»„æ¸²æŸ“

- ActivityBar æ·»åŠ  âš™ï¸ è®¾ç½®å›¾æ ‡ï¼Œç‚¹å‡»æ‰“å¼€ Settings æ¨¡å—
- é¡µé¢å¸ƒå±€ï¼šå·¦ä¾§ CategoryNavï¼ˆæŒ‰ contribution åˆ†ç»„ï¼‰+ å³ä¾§ SettingsGroupï¼ˆæ¯ç»„æ¸²æŸ“å¯¹åº”è¡¨å•æŽ§ä»¶ï¼‰
- å…¼å®¹ `ModuleConfigContribution` åè®®ï¼ˆä¸æ”¹åè®®æœ¬èº«ï¼Œä»…æ¶ˆè´¹å…¶è¾“å‡ºï¼‰

#### Scenario: ActivityBar è®¾ç½®å…¥å£ + é¡µé¢æ¸²æŸ“

- **Given** ModuleRegistry å·²æ³¨å†Œ SettingsModuleï¼ˆ`moduleId="settings"`ï¼‰
- **When** ç”¨æˆ·ç‚¹å‡» ActivityBar âš™ï¸ å›¾æ ‡
- **Then** WorkbenchArea æ‰“å¼€ SystemSettingsPageï¼Œå·¦ä¾§æ˜¾ç¤º CategoryNavï¼ˆè‡³å°‘å«"é€šç”¨"/"Agent"/"æ˜¾ç¤º"ï¼‰ï¼Œå³ä¾§æ¸²æŸ“å¯¹åº” SettingsGroup

#### Scenario: contribution åˆ†ç»„æ¸²æŸ“

- **Given** ModuleConfigContribution æ³¨å†Œäº† `ui.theme`ï¼ˆåˆ†ç»„"æ˜¾ç¤º"ï¼‰å’Œ `agent.default_model`ï¼ˆåˆ†ç»„"Agent"ï¼‰
- **When** SystemSettingsPage æ¸²æŸ“
- **Then** CategoryNav æ˜¾ç¤º"Agent"å’Œ"æ˜¾ç¤º"ä¸¤ä¸ªåˆ†ç»„ï¼›é€‰ä¸­"Agent"æ—¶å³ä¾§ä»…å±•ç¤º agent ç›¸å…³é¡¹

---

### Requirement: REQ-4 â€” useAppConfigStore æŒä¹…åŒ–ä¸‹æ²‰ + è·¨æ ‡ç­¾é¡µåŒæ­¥

å°† Zustand `useAppConfigStore` çš„æŒä¹…åŒ–ç›®æ ‡ä»Ž `localStorage` æ”¹ä¸º `/api/v1/config` åŽç«¯ï¼š

- `get(key)` â†’ èµ° react-query cacheï¼ˆswr ç­–ç•¥ï¼Œä¼˜å…ˆç¼“å­˜å‘½ä¸­ï¼‰
- `set(key, value)` â†’ `PUT /api/v1/config/{key}` + query invalidation
- è·¨æ ‡ç­¾é¡µåŒæ­¥ï¼šç›‘å¬ `storage` eventï¼ˆ4 è¾¹ç•Œå¤„ç†ï¼šæ­£å¸¸ / null / éžæ³• JSON / key ä¸åŒ¹é…ï¼‰

#### Scenario: è®¾ç½®å˜æ›´åŽ reload ä¸ä¸¢

- **Given** ç”¨æˆ·é€šè¿‡ Settings UI å°† `ui.theme` æ”¹ä¸º `"light"`
- **When** é¡µé¢ reloadï¼ˆF5ï¼‰
- **Then** `useAppConfigStore` åˆå§‹åŒ–æ—¶ä»Ž `/api/v1/config/ui.theme` è¯»å–åˆ° `"light"`ï¼ŒUI å±•ç¤ºäº®è‰²ä¸»é¢˜

#### Scenario: è·¨æ ‡ç­¾é¡µåŒæ­¥

- **Given** æ ‡ç­¾é¡µ A å’Œ B å‡æ‰“å¼€ Settings é¡µé¢
- **When** æ ‡ç­¾é¡µ A ä¿®æ”¹ `agent.default_model` ä¸º `"gpt-4o"`
- **Then** æ ‡ç­¾é¡µ B çš„ `useAppConfigStore` åœ¨ 500ms å†…åæ˜ æ–°å€¼ `"gpt-4o"`ï¼ˆé€šè¿‡ `storage` event â†’ react-query refetchï¼‰

#### Scenario: localStorage æ®‹ç•™æ•°æ®ä¸æ±¡æŸ“

- **Given** `localStorage` ä¸­å­˜åœ¨æ—§ç‰ˆ `app-config` keyï¼ˆè¿ç§»å‰æ®‹ç•™ï¼‰
- **When** `useAppConfigStore` åˆå§‹åŒ–
- **Then** å¿½ç•¥ localStorage æ—§æ•°æ®ï¼Œä»…ä»Ž `/api/v1/config/*` åŽç«¯è¯»å–ï¼ˆè‹¥åŽç«¯æ— æ•°æ®åˆ™ç”¨ store é»˜è®¤å€¼ï¼‰

---

## ADDED Requirementsï¼ˆprototype åæŽ¨ï¼‰

> **æ¥æº**: `prototypes/design-prompt.md` + `prototypes/ui-ux-logic.md` + `aigc-desktop-ui.design/pages/settings.html` åå‘æ‹†è§£ã€‚
> **ç›®çš„**: è¡¥å……åŽŸåž‹è®¾è®¡ä¸­å·²æ˜¾çŽ°ä½†åŽŸ Â§1â€“Â§4 Requirements æœªè¦†ç›–çš„çŠ¶æ€æœºã€é”™è¯¯è¾¹ç•Œã€æŒä¹…åŒ–è¯­ä¹‰ã€å¹¶å‘çº¦æŸã€API è¡Œä¸ºã€é…ç½®é»˜è®¤å€¼ã€‚
> **REQ ID è§„åˆ™**: `REQ-SETTINGS-{CATEGORY}-{NN}` ç±»åˆ«æžšä¸¾ï¼š`UI` / `STORE` / `BE` / `STATE` / `ERR` / `CFG` / `SH` / `SOURCE`ã€‚

---

### Requirement: REQ-SETTINGS-UI-01 â€” Settings é¡µé¢äº”åŒºåŸŸå¸ƒå±€

`SystemSettingsPage` ç”± 5 ä¸ªå›ºå®šåŒºåŸŸç»„æˆï¼Œæ¸²æŸ“é¡ºåºè‡ªä¸Šè€Œä¸‹ï¼šTitleBarï¼ˆ`h-11 bg-card border-b`ï¼‰+ ActivityBarï¼ˆ`w-12 bg-card border-r`ï¼‰+ CategoryNavï¼ˆ`w-56 bg-sidebar border-r`ï¼‰+ SettingsContentï¼ˆ`flex-1 overflow-y-auto bg-background`ï¼‰+ StatusBarï¼ˆ`h-7 bg-card border-t`ï¼‰ã€‚

#### Scenario: æ¡Œé¢æ–­ç‚¹ä¸‹äº”åŒºåŸŸå®Œæ•´æ¸²æŸ“

- **Given** Tauri çª—å£å®½åº¦ â‰¥ 1024px ä¸” `ModuleRegistry` å·²æ³¨å†Œ `moduleId="settings"`
- **When** ç”¨æˆ·ç‚¹å‡» ActivityBar âš™ï¸ å›¾æ ‡
- **Then** `WorkbenchArea` æ¸²æŸ“ `SystemSettingsPage`ï¼Œä»Žå·¦åˆ°å³å¯è§ ActivityBarï¼ˆ48pxï¼‰+ CategoryNavï¼ˆ224pxï¼‰+ SettingsContentï¼ˆå¼¹æ€§å¡«å……ï¼‰ï¼Œé¡¶éƒ¨ TitleBarï¼ˆ44pxï¼‰+ åº•éƒ¨ StatusBarï¼ˆ28pxï¼‰ï¼ŒåŒºåŸŸä¹‹é—´åˆ†åˆ«ç”± `border-r` / `border-b` / `border-t` åˆ†éš”

#### Scenario: SettingsContent ä¸Ž CategoryNav é€šè¿‡ border-r åˆ†éš”

- **Given** Settings é¡µé¢å¤„äºŽ default çŠ¶æ€ï¼ˆ"é€šç”¨" åˆ†ç±» activeï¼‰
- **When** è§†è§‰æ£€æŸ¥ CategoryNav ä¸Ž SettingsContent è¾¹ç•Œ
- **Then** äºŒè€…ä¹‹é—´å­˜åœ¨ `border-r border-border`ï¼ˆè‰²å€¼ `#1E2430`ï¼‰ï¼ŒSection ä¹‹é—´å­˜åœ¨ `border-b border-border`ï¼Œè®¾ç½®é¡¹ä¹‹é—´æ— åˆ†éš”çº¿ï¼ˆ`py-2.5` é—´è·åŒºåˆ†ï¼‰

---

### Requirement: REQ-SETTINGS-UI-02 â€” CategoryNav 12 åˆ†ç±» + æœç´¢è¿‡æ»¤

`CategoryNav` å›ºå®šæ¸²æŸ“ 12 ä¸ªåˆ†ç±»ï¼ˆ`general` / `appearance` / `storage` / `ai-services` / `task-queue` / `plugins` / `models` / `notifications` / `shortcuts` / `security` / `diagnostics` / `about`ï¼‰ï¼Œæ¯ä¸ªåˆ†ç±»æœ‰ `key` + `icon`ï¼ˆLucideï¼‰+ `label`ã€‚æœç´¢æ¡†è¾“å…¥è§¦å‘å®¢æˆ·ç«¯è¿‡æ»¤ï¼ŒåŒ¹é…è§„åˆ™ä¸º `category.label.includes(query) || category.key.includes(query)`ï¼ˆä¸åŒºåˆ†å¤§å°å†™ï¼‰ã€‚

#### Scenario: é»˜è®¤æ€å±•ç¤º 12 ä¸ªåˆ†ç±»

- **Given** Settings é¡µé¢åˆå§‹åŠ è½½å®Œæˆï¼Œ`useAppConfigStore` å…¨éƒ¨ key å·²åŠ è½½
- **When** è§†è§‰æ‰«æ CategoryNav
- **Then** ä»Žä¸Šè‡³ä¸‹ä¾æ¬¡æ˜¾ç¤º 12 ä¸ªåˆ†ç±»é¡¹ï¼Œæ¯é¡¹å« `w-[15px] h-[15px]` å›¾æ ‡ + æ–‡å­— labelï¼Œ"é€šç”¨" å¤„äºŽ activeï¼ˆ`bg-sidebar-accent` + å·¦ä¾§ `w-0.5 bg-primary` ç«–æ¡ï¼‰

#### Scenario: æœç´¢ "agent" ä»…åŒ¹é… AI æœåŠ¡åˆ†ç±»

- **Given** CategoryNav å¤„äºŽ default çŠ¶æ€ï¼ˆ12 é¡¹æ˜¾ç¤ºï¼‰
- **When** åœ¨ CategorySearch è¾“å…¥æ¡†è¾“å…¥ "agent"
- **Then** åˆ—è¡¨è¿‡æ»¤åŽä»…å‰© "AI æœåŠ¡"ï¼ˆicon=`bot`ï¼‰ä¸€é¡¹ï¼Œæœç´¢æ¡†å³ä¾§å‡ºçŽ° clear æŒ‰é’®

#### Scenario: æœç´¢æ— ç»“æžœæ˜¾ç¤ºç©ºæ€

- **Given** CategoryNav å¤„äºŽ default çŠ¶æ€
- **When** åœ¨ CategorySearch è¾“å…¥ "noresult"
- **Then** åˆ—è¡¨æ¸…ç©ºï¼Œå±…ä¸­æ˜¾ç¤º `search` å›¾æ ‡ + `text-xs text-muted-foreground` æ–‡æœ¬ "æœªæ‰¾åˆ°åŒ¹é…çš„è®¾ç½®é¡¹"

---

### Requirement: REQ-SETTINGS-UI-03 â€” SettingsControl 6 ç§æŽ§ä»¶ç±»åž‹ + è§†è§‰è§„èŒƒ

æ¯ä¸ª `SettingsItem` ç»‘å®šä¸€ç§æŽ§ä»¶ç±»åž‹ï¼ŒæŒ‰ `controlType` åˆ†å‘æ¸²æŸ“ï¼š`toggle`ï¼ˆ`w-9 h-5 rounded-full` + `w-4 h-4` dotï¼‰/ `dropdown`ï¼ˆ`h-7 px-2.5 rounded-md text-xs bg-input border border-border` + `chevron-down`ï¼‰/ `segmented`ï¼ˆ`flex rounded-md overflow-hidden border border-border`ï¼Œactive=`bg-primary text-primary-foreground`ï¼‰/ `stepper`ï¼ˆ`[-] input [+]` ä¸‰æ®µï¼Œ`font-mono text-xs`ï¼‰/ `text`ï¼ˆ`h-7 rounded-md px-2 text-xs bg-input border border-border font-mono`ï¼Œå¯å åŠ  `unit` æˆ– `browse` åŽç¼€ï¼‰/ `button`ï¼ˆ`px-3 h-7 rounded-md text-xs border border-border bg-transparent`ï¼‰ã€‚

#### Scenario: Toggle æŽ§ä»¶ ON/OFF è§†è§‰åˆ‡æ¢

- **Given** é…ç½®é¡¹ `agent.failover` å€¼ä¸º `true`
- **When** æ¸²æŸ“ Toggle æŽ§ä»¶
- **Then** å®¹å™¨èƒŒæ™¯ `bg-primary`ï¼ˆ`#22C55E`ï¼‰ï¼Œç™½è‰² dot `absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white`ï¼›å½“å€¼å˜ä¸º `false` æ—¶å®¹å™¨å˜ `bg-muted`ï¼Œdot ç§»åŠ¨è‡³ `left-0.5`

#### Scenario: Stepper æŽ§ä»¶è¾¹ç•Œå€¼ä¸æº¢å‡º

- **Given** é…ç½®é¡¹ `task_queue.concurrency` å®šä¹‰ `min=1` / `max=10` / `step=1`
- **When** ç”¨æˆ·åœ¨å½“å‰å€¼=10 æ—¶ç‚¹å‡» `[+]` æŒ‰é’®ï¼Œæˆ–åœ¨å½“å‰å€¼=1 æ—¶ç‚¹å‡» `[-]` æŒ‰é’®
- **Then** å¯¹åº”æŒ‰é’® `disabled` ä¸” `cursor-not-allowed`ï¼Œæ•°å€¼ä¸å˜ï¼Œä¸è§¦å‘ PUT è¯·æ±‚

---

### Requirement: REQ-SETTINGS-STORE-01 â€” useAppConfigStore çŠ¶æ€ä¸Ž Actions

`useAppConfigStore`ï¼ˆZustandï¼‰çš„ stateï¼š`configMap: Record<string, string>` + `isLoading: boolean` + `errorMap: Record<string, string>` + `lastSyncTs: number`ã€‚Actionsï¼š`initConfig()`ï¼ˆæ‰¹é‡ GET åˆå§‹åŒ–ï¼‰/ `getConfig(key)` / `setConfig(key, value)`ï¼ˆPUT + invalidateï¼‰/ `deleteConfig(key)`ï¼ˆDELETE å¹‚ç­‰ï¼‰/ `bulkSet(items)`ï¼ˆPOST bulkï¼‰/ `onStorageEvent(event)`ï¼ˆè·¨æ ‡ç­¾é¡µå¤„ç†ï¼‰ã€‚**Persist ä¸­é—´ä»¶**: NONEï¼›**Middleware**: react-query integrationï¼ˆswr ç­–ç•¥ï¼Œ`staleTime=30s`ã€`cacheTime=5min`ã€`retry=1`ï¼‰ã€‚

#### Scenario: setConfig è°ƒç”¨ PUT å¹¶è§¦å‘ query invalidate

- **Given** `useAppConfigStore` å·²åˆå§‹åŒ–ï¼Œ`useConfig("ui.theme")` ç¼“å­˜å½“å‰ä¸º `"dark"`
- **When** è°ƒç”¨ `setConfig("ui.theme", "light")`
- **Then** ä¾æ¬¡æ‰§è¡Œï¼š`PUT /api/v1/config/ui.theme` body `{"value": "\"light\""}` â†’ è¿”å›ž 200 â†’ `queryClient.invalidateQueries(["config", "ui.theme"])` â†’ è§¦å‘ refetch â†’ store `configMap["ui.theme"]` æ›´æ–°ä¸º `"light"`ï¼Œ`lastSyncTs` æ›´æ–°

#### Scenario: react-query useConfig ç¼“å­˜å‘½ä¸­

- **Given** `useConfig("ui.theme")` å·²åœ¨ 30s å†…æˆåŠŸ fetch ä¸€æ¬¡
- **When** ç»„ä»¶å†æ¬¡è°ƒç”¨ `useConfig("ui.theme")`
- **Then** è¿”å›žç¼“å­˜æ•°æ®ï¼Œä¸å‘å‡ºæ–°çš„ GET è¯·æ±‚ï¼Œ`isLoading=false`

---

### Requirement: REQ-SETTINGS-STORE-02 â€” æŒä¹…åŒ–ä¸‹æ²‰ + localStorage æ®‹ç•™é™é»˜å¿½ç•¥

`useAppConfigStore` çš„æŒä¹…åŒ–ç›®æ ‡ä»Ž `localStorage` æ”¹ä¸º `/api/v1/config` åŽç«¯ã€‚åˆå§‹åŒ–æ—¶æ£€æµ‹ localStorage ä¸­æ—§ç‰ˆ `app-config` key â†’ ä»…è®°å½•å­˜åœ¨äº‹å®žä½†**ä¸è¯»å–ä»»ä½•å€¼**ã€**ä¸åˆ é™¤è¯¥ key**ï¼ˆé¿å…å½±å“å…¶ä»–æ¨¡å—çš„åˆæ³• localStorage ä½¿ç”¨ï¼‰ï¼Œä»…ä»Ž `/api/v1/config/*` åŽç«¯è¯»å–ï¼›åŽç«¯æ— æ•°æ®æ—¶ä½¿ç”¨ `ModuleConfigContribution` ä¸­å®šä¹‰çš„ `defaultValue`ã€‚

#### Scenario: localStorage æ®‹ç•™ app-config ä¸æ±¡æŸ“ store

- **Given** `localStorage` ä¸­å­˜åœ¨ key `"app-config"` å€¼ä¸º `{"ui.theme":"light"}`ï¼ˆè¿ç§»å‰æ®‹ç•™ï¼‰
- **When** `useAppConfigStore` åˆå§‹åŒ–
- **Then** æŽ§åˆ¶å°ä¸è¾“å‡ºä»»ä½•è¯»å–/è­¦å‘Šæ—¥å¿—ï¼›store ä¸­ `ui.theme` å–å€¼ä¸ºåŽç«¯ `GET /api/v1/config/ui.theme` çš„è¿”å›žå€¼ï¼ˆæ— åˆ™ç”¨ store é»˜è®¤å€¼ `"dark"`ï¼‰ï¼›localStorage ä¸­ `"app-config"` åŽŸå€¼ä¿ç•™æœªåˆ é™¤

#### Scenario: åŽç«¯æ— æ•°æ®æ—¶ä½¿ç”¨ ModuleConfigContribution é»˜è®¤å€¼

- **Given** `ModuleConfigContribution` ä¸­ `agent.failover` çš„ `defaultValue="false"`
- **And** åŽç«¯ `GET /api/v1/config/agent.failover` è¿”å›ž 404
- **When** `useConfig("agent.failover")` é¦–æ¬¡è¿”å›ž
- **Then** è¿”å›ž `"false"`ï¼ˆé»˜è®¤å€¼ï¼‰ï¼Œ`isLoading=false`ï¼ŒUI æ¸²æŸ“ Toggle OFF æ€

---

### Requirement: REQ-SETTINGS-STATE-01 â€” SettingsItem æŽ§ä»¶çŠ¶æ€æœº

æ¯ä¸ª `SettingsItem` æŽ§ä»¶å­˜åœ¨ 7 ä¸ªçŠ¶æ€ï¼š`loading` / `loaded` / `saving` / `save-success` / `save-error` / `syncing` / `disabled`ã€‚çŠ¶æ€è½¬ç§»ç”± API è¯·æ±‚ç”Ÿå‘½å‘¨æœŸä¸Ž storage event è§¦å‘ã€‚

#### Scenario: loaded â†’ saving â†’ save-success è½¬æ¢

- **Given** Toggle æŽ§ä»¶å¤„äºŽ `loaded` çŠ¶æ€ï¼Œå€¼ä¸º `false`
- **When** ç”¨æˆ·ç‚¹å‡» Toggle è§¦å‘ `setConfig("agent.failover", true)`ï¼ˆPUT è¯·æ±‚è¿›è¡Œä¸­ï¼‰
- **Then** Toggle ç«‹å³åˆ‡æ¢è‡³ `saving` çŠ¶æ€ï¼ˆdot é€æ˜Žåº¦ `opacity-70`ã€ä¸å¯ç‚¹å‡»ã€ä¹è§‚æ›´æ–°ä¸º `true`ï¼‰ï¼›PUT è¿”å›ž 200 åŽè½¬ç§»è‡³ `save-success`ï¼ˆæ¢å¤å¸¸æ€ï¼Œ`save-success` ç­‰åŒ `loaded`ï¼‰

#### Scenario: save-error æ—¶æŽ§ä»¶å›žå¼¹åˆ°æ—§å€¼

- **Given** Toggle å½“å‰ store ç¼“å­˜æ—§å€¼ä¸º `false`
- **When** `setConfig("agent.failover", true)` çš„ PUT è¯·æ±‚è¿”å›ž 5xxï¼ˆç½‘ç»œé”™è¯¯ï¼‰
- **Then** Toggle è½¬ç§»è‡³ `save-error` çŠ¶æ€ï¼šå€¼å›žå¼¹è‡³ `false`ã€çŸ­æš‚çº¢æ¡†é—ªçƒ 300msã€StatusBar æ˜¾ç¤ºçº¢å­— "ä¿å­˜å¤±è´¥: ç½‘ç»œé”™è¯¯"ï¼Œ2s åŽæ¢å¤ `loaded` çŠ¶æ€

#### Scenario: syncing çŠ¶æ€è§¦å‘é»„è‰²è¾¹æ¡†é—ªçƒ

- **Given** Toggle å¤„äºŽ `loaded` çŠ¶æ€ï¼Œå€¼ä¸º `false`
- **When** è·¨æ ‡ç­¾é¡µ `storage` event æºå¸¦ `{"key":"agent.failover","value":"true"}` åˆ°è¾¾
- **Then** Toggle è½¬ç§»è‡³ `syncing` çŠ¶æ€ï¼ˆ`border-[#F59E0B]` é»„è‰²è¾¹æ¡† 300msï¼‰ã€refetch åŽå€¼æ›´æ–°ä¸º `true`ã€StatusBar æ˜¾ç¤º "å·²åœ¨å…¶ä»–æ ‡ç­¾é¡µæ›´æ–°" 2s

---

### Requirement: REQ-SETTINGS-STATE-02 â€” é¡µé¢çº§çŠ¶æ€ï¼šinitializing / ready / offline

`SystemSettingsPage` é¡µé¢çº§çŠ¶æ€ç”±å…¨å±€ `connectionStatus` + `useAppConfigStore.isLoading` + `errorMap` æŽ¨å¯¼ï¼š`initializing`ï¼ˆé¡µé¢ mountï¼ŒAPI è¯·æ±‚ä¸­ï¼‰/ `ready`ï¼ˆå…¨éƒ¨ API è¿”å›žï¼‰/ `partial-ready`ï¼ˆéƒ¨åˆ† 200 + éƒ¨åˆ† 404ï¼‰/ `offline`ï¼ˆfetch rejectedï¼‰ã€‚

#### Scenario: offline æ—¶å…¨é¡µé™çº§ + disabled

- **Given** `connectionStatus === 'offline'`ï¼ˆfetch rejectedï¼‰
- **When** ç”¨æˆ·è¿›å…¥ Settings é¡µé¢æˆ–ç¦»çº¿å‘ç”Ÿåœ¨é¡µé¢æ‰“å¼€åŽ
- **Then** SettingsContent é¡¶éƒ¨æ¸²æŸ“é”™è¯¯æ¨ªå¹… `bg-[rgba(239,68,68,0.1)] border border-[#EF4444] rounded-md px-4 py-3`ï¼Œæ–‡æœ¬ "æ— æ³•è¿žæŽ¥åˆ°é…ç½®æœåŠ¡"ï¼Œå³ä¾§ "é‡è¯•" æŒ‰é’®ï¼›StatusBar æ˜¾ç¤º red-dot + "ç¦»çº¿"ï¼›æ‰€æœ‰æŽ§ä»¶ `opacity-50 pointer-events-none`

#### Scenario: partial-ready ä½¿ç”¨ ModuleConfigContribution é»˜è®¤å€¼

- **Given** `initConfig()` æ‰¹é‡è¯·æ±‚ä¸­ï¼š3 ä¸ª key è¿”å›ž 200ï¼Œ2 ä¸ª key è¿”å›ž 404
- **When** è¯·æ±‚å®Œæˆ
- **Then** é¡µé¢çŠ¶æ€ä¸º `partial-ready`ï¼š200 çš„ key æ˜¾ç¤ºå®žé™…å€¼ï¼Œ404 çš„ key ä½¿ç”¨ `ModuleConfigContribution.defaultValue`ï¼›StatusBar ä»ä¸º green-dot + "è®¾ç½®å·²è‡ªåŠ¨ä¿å­˜"ï¼›ç”¨æˆ·å¯æ­£å¸¸äº¤äº’

---

### Requirement: REQ-SETTINGS-ERR-01 â€” PUT å¤±è´¥é”™è¯¯è¾¹ç•Œ

PUT `/api/v1/config/{key}` å¤±è´¥åˆ†ä¸¤ç±»ï¼š(1) 400 `invalid_json` â†’ æŽ§ä»¶å€¼å›žå¼¹ + TextInput çº¢æ¡† + ä¸‹æ–¹ `text-[11px] text-[#EF4444]` é”™è¯¯æç¤ºï¼ˆToggle/Dropdown ç”±ç³»ç»Ÿç”Ÿæˆ JSONï¼Œ400 å‡ºçŽ°æ—¶ä¸ºå¼‚å¸¸ï¼‰ï¼›(2) 5xx æˆ–ç½‘ç»œé”™è¯¯ â†’ æŽ§ä»¶å›žå¼¹ + StatusBar çº¢å­— "ä¿å­˜å¤±è´¥: {msg}"ï¼Œ2s åŽæ¢å¤å¸¸æ€ã€‚

#### Scenario: TextInput 400 çº¢æ¡†æç¤º

- **Given** é…ç½®é¡¹ `storage.model_dir` å½“å‰å€¼ä¸º `"D:\\Models"`
- **When** ç”¨æˆ·è¾“å…¥éžæ³•å­—ç¬¦è§¦å‘ PUT è¿”å›ž 400 `{"error":"invalid_json","detail":"unexpected token"}`
- **Then** TextInput è¾¹æ¡†å˜ä¸º `border-[#EF4444]`ï¼›ä¸‹æ–¹å‡ºçŽ° `text-[11px] text-[#EF4444]` "å€¼æ ¼å¼æ— æ•ˆ: unexpected token"ï¼›è¾“å…¥æ¡† focus è‡ªåŠ¨é€‰ä¸­æ–‡æœ¬ï¼›å€¼å›žå¼¹è‡³ `"D:\\Models"`

#### Scenario: 5xx ç½‘ç»œé”™è¯¯çº¢å­— StatusBar

- **Given** Dropdown å½“å‰æ˜¾ç¤º "ComfyUI"
- **When** `PUT /api/v1/config/agent.default_provider` è¿”å›ž 502
- **Then** Dropdown å›žå¼¹è‡³åŽŸå€¼ï¼›StatusBar æ˜¾ç¤º `text-[#EF4444]` "ä¿å­˜å¤±è´¥: ç½‘ç»œé”™è¯¯"ï¼ŒæŒç»­ 2s åŽæ¢å¤ "è®¾ç½®å·²è‡ªåŠ¨ä¿å­˜"

---

### Requirement: REQ-SETTINGS-ERR-02 â€” è·¨æ ‡ç­¾é¡µ storage event 4 è¾¹ç•Œå¤„ç†

`useAppConfigStore.onStorageEvent(event)` å¿…é¡»æŒ‰ä»¥ä¸‹ 4 è¾¹ç•Œåˆ†ç±»å¤„ç†ï¼š(a) `event.newValue === null`ï¼ˆlocalStorage.removeItem è§¦å‘ï¼‰â†’ å¿½ç•¥ï¼›(b) `newValue` éžåˆæ³• JSON â†’ `try/catch JSON.parse` é™é»˜å¿½ç•¥ï¼Œä¸æ‰“æ—¥å¿—ï¼›(c) è§£æžåŽ `parsed.key` ä¸åœ¨ `ModuleConfigContribution` æ³¨å†Œè¡¨ä¸­ â†’ å¿½ç•¥ï¼›(d) æ­£å¸¸ â†’ `queryClient.invalidateQueries(["config", key])` + refetch + UI æ›´æ–° + StatusBar "å·²åœ¨å…¶ä»–æ ‡ç­¾é¡µæ›´æ–°"ã€‚

#### Scenario: æ­£å¸¸åŒæ­¥è§¦å‘ refetch

- **Given** æ ‡ç­¾é¡µ A å’Œ B å‡æ‰“å¼€ Settings
- **When** æ ‡ç­¾é¡µ A è°ƒç”¨ `setConfig("agent.default_model", "gpt-4o")` æˆåŠŸåŽå†™å…¥ `localStorage.setItem("config-sync-signal", JSON.stringify({key:"agent.default_model", value:"\"gpt-4o\"", ts:1721000000000}))`
- **Then** æ ‡ç­¾é¡µ B åœ¨ 500ms å†… `storage` event è§¦å‘ â†’ è§£æžåˆæ³• JSON â†’ key åŒ¹é… â†’ `invalidateQueries` + refetch â†’ Dropdown å€¼æ›´æ–°ä¸º "gpt-4o" â†’ é»„è‰²è¾¹æ¡†é—ªçƒ 300ms

#### Scenario: null newValue é™é»˜å¿½ç•¥

- **Given** æ ‡ç­¾é¡µ B å·²æ‰“å¼€ Settings
- **When** åŒæºå…¶ä»–è„šæœ¬è°ƒç”¨ `localStorage.removeItem("config-sync-signal")` è§¦å‘ `storage` eventï¼Œ`event.newValue === null`
- **Then** `useAppConfigStore.onStorageEvent` ç«‹å³ returnï¼Œä¸è°ƒç”¨ invalidateQueriesï¼Œæ—  UI å˜åŒ–ï¼Œæ— æŽ§åˆ¶å°æ—¥å¿—

#### Scenario: éžæ³• JSON é™é»˜å¿½ç•¥

- **Given** æ ‡ç­¾é¡µ B å·²æ‰“å¼€ Settings
- **When** `storage` event `event.newValue === "\"{broken json\""`
- **Then** `JSON.parse` æŠ›å‡ºå¼‚å¸¸è¢«æ•èŽ·ï¼Œå‡½æ•° returnï¼Œæ—  UI å˜åŒ–ï¼Œæ—  `console.error` è¾“å‡º

#### Scenario: key ä¸åŒ¹é…é™é»˜å¿½ç•¥

- **Given** æ ‡ç­¾é¡µ B å·²æ‰“å¼€ Settingsï¼Œ`ModuleConfigContribution` æœªæ³¨å†Œ `"other-app.foo"`
- **When** `storage` event `event.newValue === '{"key":"other-app.foo","value":"\"bar\""}'`
- **Then** è§£æžæˆåŠŸä½† `key` ä¸åœ¨æ³¨å†Œè¡¨ä¸­ï¼Œå‡½æ•° returnï¼Œæ—  UI å˜åŒ–ï¼Œæ— æŽ§åˆ¶å°æ—¥å¿—

---

### Requirement: REQ-SETTINGS-ERR-03 â€” bulk äº‹åŠ¡å›žæ»šé”™è¯¯

`POST /api/v1/config/bulk` åŽç«¯æ£€æµ‹åˆ°ä»»ä¸€ `value` éžæ³• JSON â†’ äº‹åŠ¡å›žæ»šï¼Œ0 æ¡å†™å…¥ï¼Œè¿”å›ž 400ã€‚å‰ç«¯å¤„ç†ï¼šæ˜¾ç¤ºé”™è¯¯æ¨ªå¹… "æ‰¹é‡ä¿å­˜å¤±è´¥: {detail}"ï¼Œæ‰€æœ‰å—å½±å“çš„æŽ§ä»¶ä¿æŒåŽŸå€¼ï¼Œç”¨æˆ·å¯é€æ¡ä¿®æ­£åŽé‡è¯•ã€‚

#### Scenario: bulk éƒ¨åˆ†éžæ³•è§¦å‘å…¨éƒ¨å›žæ»š

- **Given** `system_settings` è¡¨ä¸ºç©º
- **When** `POST /api/v1/config/bulk` body `{"items":[{"key":"a","value":"\"1\""},{"key":"b","value":"{invalid}"},{"key":"c","value":"\"3\""}]}`
- **Then** è¿”å›ž 400 `{"error":"invalid_json","detail":"items[1].value: ..."}`ï¼›æ•°æ®åº“ 0 æ¡å†™å…¥ï¼›å‰ç«¯å±•ç¤ºé”™è¯¯æ¨ªå¹… "æ‰¹é‡ä¿å­˜å¤±è´¥: items[1].value: ..."ï¼Œä¸ä¿®æ”¹ä»»ä½• store ç¼“å­˜

---

### Requirement: REQ-SETTINGS-BE-01 â€” bulk ç«¯ç‚¹äº‹åŠ¡åŽŸå­æ€§ + 200/400 å“åº”

`POST /api/v1/config/bulk` æŽ¥æ”¶ `{"items": [{key, value}]}`ï¼Œåœ¨å•ä¸ª SQLite/PostgreSQL äº‹åŠ¡ä¸­æ‰§è¡Œå…¨éƒ¨ upsertï¼›ä»»ä¸€ `value` éžåˆæ³• JSON â†’ äº‹åŠ¡å›žæ»šï¼Œè¿”å›ž 400ï¼›å…¨éƒ¨æˆåŠŸ â†’ è¿”å›ž 200 ä¸” `items` ä¸­æ¯æ¡å‡å¯åœ¨éšåŽ `GET /api/v1/config/{key}` ä¸­è¯»åˆ°ã€‚

#### Scenario: bulk å…¨åˆæ³•å†™å…¥ 3 æ¡

- **Given** `system_settings` è¡¨ä¸ºç©º
- **When** `POST /api/v1/config/bulk` body `{"items":[{"key":"a","value":"\"1\""},{"key":"b","value":"\"2\""},{"key":"c","value":"\"3\""}]}`
- **Then** è¿”å›ž 200ï¼Œäº‹åŠ¡æäº¤ï¼›éšåŽ `GET /api/v1/config/a` / `b` / `c` å‡è¿”å›žå¯¹åº” `{key, value}`

#### Scenario: bulk ç©º items æ•°ç»„è¿”å›ž 400

- **Given** ä»»æ„çŠ¶æ€
- **When** `POST /api/v1/config/bulk` body `{"items":[]}`
- **Then** è¿”å›ž 400 `{"error":"empty_items","detail":"items must be non-empty array"}`

---

### Requirement: REQ-SETTINGS-BE-02 â€” DELETE ç«¯ç‚¹å¹‚ç­‰æ€§

`DELETE /api/v1/config/{key}` åœ¨ key ä¸å­˜åœ¨æ—¶ä»è¿”å›ž 200ï¼Œä¸æŠ› 404ï¼ˆå¹‚ç­‰è¯­ä¹‰ï¼‰ï¼Œä¾¿äºŽå‰ç«¯è°ƒç”¨æ–¹æ— éœ€å…ˆ GET åˆ¤æ–­å­˜åœ¨æ€§ã€‚

#### Scenario: DELETE ä¸å­˜åœ¨çš„ key ä»è¿”å›ž 200

- **Given** `system_settings` è¡¨æ—  `no.such.key`
- **When** `DELETE /api/v1/config/no.such.key`
- **Then** è¿”å›ž 200ï¼Œå“åº”ä½“ `{"deleted": false}` æˆ–ç©ºå¯¹è±¡ï¼Œæ•°æ®åº“æ— å˜åŒ–

#### Scenario: DELETE å­˜åœ¨çš„ key è¿”å›ž 200 ä¸” key æ¶ˆå¤±

- **Given** `system_settings` è¡¨å­˜åœ¨ `ui.theme = "\"dark\""`
- **When** `DELETE /api/v1/config/ui.theme`
- **Then** è¿”å›ž 200 `{"deleted": true}`ï¼›éšåŽ `GET /api/v1/config/ui.theme` è¿”å›ž 404 `{"error":"not_found"}`

---

### Requirement: REQ-SETTINGS-CFG-01 â€” 12 åˆ†ç±»æ³¨å†Œè¡¨ä¸Žé»˜è®¤é…ç½®é”®

`ModuleConfigContribution` æ³¨å†Œ 12 ä¸ªåˆ†ç±»ï¼ˆgeneral/appearance/storage/ai-services/task-queue/plugins/models/notifications/shortcuts/security/diagnostics/aboutï¼‰ï¼Œæ¯ä¸ªåˆ†ç±»åŒ…å«è‹¥å¹² `SettingsItemDef`ã€‚ä»¥ä¸‹é”®ä¸ºåŽŸåž‹å·²æ˜¾å¼åˆ—ä¸¾çš„é…ç½®é”®ï¼Œå¿…é¡»åœ¨ `system_settings` è¡¨ä¸­æ”¯æŒï¼š

| Category | Key | controlType | é»˜è®¤å€¼ | çº¦æŸ |
|----------|-----|-------------|-------|------|
| general | `app.auto_update` | toggle | `true` | â€” |
| general | `app.language` | dropdown | `"zh-CN"` | é€‰é¡¹: `zh-CN` / `en-US` |
| general | `ui.theme` | segmented | `"dark"` | é€‰é¡¹: `dark` / `light` / `system` |
| general | `app.auto_start` | toggle | `false` | â€” |
| general | `window.default_size` | dropdown | `"1280x800"` | é€‰é¡¹: `1280x800` / `1440x900` / `1920x1080` |
| general | `window.remember_position` | toggle | `true` | â€” |
| general | `window.minimize_to_tray` | toggle | `true` | â€” |
| ai-services | `agent.default_provider` | dropdown | `"comfyui"` | é€‰é¡¹ç”± `ai_service_configs.refresh_providers` è¿”å›ž |
| ai-services | `agent.api_timeout` | stepper | `30` | min=5, max=120, step=5, unit="ç§’" |
| ai-services | `agent.concurrency` | stepper | `3` | min=1, max=10, step=1 |
| ai-services | `agent.failover` | toggle | `true` | â€” |
| storage | `storage.model_dir` | text+browse | `"D:\\Models"` | Windows è·¯å¾„ |
| storage | `storage.asset_dir` | text+browse | `"D:\\ç´ æåº“"` | Windows è·¯å¾„ |
| storage | `storage.scan_interval` | dropdown | `"5min"` | é€‰é¡¹: `1min` / `5min` / `15min` / `1hour` / `disabled` |
| storage | `storage.disk_warning_threshold` | stepper | `90` | min=50, max=99, step=1, unit="%" |
| task-queue | `task_queue.max_parallel` | stepper | `3` | min=1, max=20, step=1 |
| task-queue | `task_queue.auto_retry` | toggle | `true` | â€” |
| task-queue | `task_queue.notify_on_complete` | toggle | `true` | â€” |
| task-queue | `task_queue.cleanup_after` | dropdown | `"7d"` | é€‰é¡¹: `1d` / `7d` / `30d` / `never` |
| diagnostics | `diagnostics.log_level` | dropdown | `"INFO"` | é€‰é¡¹: `DEBUG` / `INFO` / `WARN` / `ERROR` |
| diagnostics | `diagnostics.log_max_size` | stepper | `10` | min=1, max=100, step=1, unit="MB" |
| diagnostics | `diagnostics.perf_monitor` | toggle | `false` | â€” |

#### Scenario: å¯åŠ¨æ—¶åˆå§‹åŒ–æ‰€æœ‰ key é»˜è®¤å€¼

- **Given** åŽç«¯ `system_settings` è¡¨ä¸ºç©º
- **When** `useAppConfigStore.initConfig()` å¹¶è¡Œè¯·æ±‚ä¸Šè¿° 22 ä¸ª key å…¨éƒ¨è¿”å›ž 404
- **Then** store ç¼“å­˜æ¯ä¸ª key ä¸ºä¸Šè¡¨ `é»˜è®¤å€¼` åˆ—å¯¹åº” JSON å­—ç¬¦ä¸²ï¼ˆå¦‚ `app.auto_update` â†’ `"true"`ï¼Œ`storage.model_dir` â†’ `"\"D:\\\\Models\""`ï¼‰ï¼ŒUI æ¸²æŸ“å„æŽ§ä»¶å¯¹åº”é»˜è®¤æ€

#### Scenario: Dropdown é€‰é¡¹åŠ¨æ€åŠ è½½ï¼ˆagent.default_providerï¼‰

- **Given** `agent.default_provider` å·²é…ç½®ä¸º `"comfyui"`
- **When** æ¸²æŸ“è¯¥ Dropdown æŽ§ä»¶æ—¶
- **Then** è§¦å‘ `GET /api/v1/ai-services/providers` èŽ·å–å½“å‰å¯ç”¨ provider åˆ—è¡¨ä½œä¸º optionsï¼›è‹¥è¿”å›žä¸ºç©ºæ•°ç»„ï¼ŒDropdown å±•å¼€æ˜¾ç¤º `text-xs text-muted-foreground px-3 py-2` "æš‚æ— å¯ç”¨é€‰é¡¹"

#### Scenario: Stepper è¾¹ç•Œå€¼ä¸è§¦å‘ PUT

- **Given** `task_queue.max_parallel` å½“å‰å€¼ä¸º `20`ï¼ˆå·²è¾¾ `max`ï¼‰
- **When** ç”¨æˆ·ç‚¹å‡» `[+]` æŒ‰é’®
- **Then** æŒ‰é’® `disabled` ä¸” `cursor-not-allowed`ï¼Œä¸è§¦å‘ PUTï¼Œ`configMap["task_queue.max_parallel"]` ä¸å˜

---

### Requirement: REQ-SETTINGS-CFG-02 â€” é‡ç½®é»˜è®¤ + å¯¼å‡ºé…ç½®

Settings é¡µé¢ footer æä¾›ä¸¤ä¸ªå…¨å±€æ“ä½œï¼š(1) "é‡ç½®é»˜è®¤" æŒ‰é’® â†’ è°ƒç”¨ `POST /api/v1/config/bulk` ç”¨ä¸Šè¡¨é»˜è®¤å€¼è¦†ç›–æ‰€æœ‰ keyï¼›(2) "å¯¼å‡ºé…ç½®" æŒ‰é’® â†’ ç”Ÿæˆ JSON æ–‡ä»¶ä¸‹è½½ï¼Œå†…å®¹ä¸ºå½“å‰ store ä¸­æ‰€æœ‰ `configMap` åºåˆ—åŒ–ç»“æžœã€‚

#### Scenario: é‡ç½®é»˜è®¤æ¢å¤å‡ºåŽ‚å€¼

- **Given** ç”¨æˆ·å·²å°† `ui.theme` æ”¹ä¸º `"light"`ã€`agent.concurrency` æ”¹ä¸º `8`
- **When** ç”¨æˆ·ç‚¹å‡» footer "é‡ç½®é»˜è®¤" æŒ‰é’®å¹¶ç¡®è®¤
- **Then** è§¦å‘ `POST /api/v1/config/bulk` body å«ä¸Šè¡¨å…¨éƒ¨ 22 æ¡é»˜è®¤å€¼ï¼›äº‹åŠ¡æäº¤åŽ `invalidateQueries` æ‰€æœ‰ keyï¼›UI æ¢å¤é»˜è®¤å€¼ï¼ˆ`ui.theme="dark"`ã€`agent.concurrency=3`ï¼‰

#### Scenario: å¯¼å‡ºé…ç½®ç”Ÿæˆ JSON æ–‡ä»¶

- **Given** å½“å‰ store `configMap` å« 22 æ¡é”®å€¼å¯¹
- **When** ç”¨æˆ·ç‚¹å‡» footer "å¯¼å‡ºé…ç½®" æŒ‰é’®
- **Then** æµè§ˆå™¨è§¦å‘ä¸‹è½½ `aigc-settings-{YYYYMMDD-HHmmss}.json`ï¼Œæ–‡ä»¶å†…å®¹ä¸º `JSON.stringify(Object.fromEntries(configMap), null, 2)`

---

### Requirement: REQ-SETTINGS-SH-01 â€” é”®ç›˜å¿«æ·é”®

`SystemSettingsPage` æ”¯æŒä»¥ä¸‹é”®ç›˜å¿«æ·é”®ï¼š

| å¿«æ·é”® | ä½œç”¨åŸŸ | è¡Œä¸º |
|--------|--------|------|
| `â†‘` / `â†“` | CategoryNav focus | åœ¨åˆ†ç±»åˆ—è¡¨ä¸­ä¸Šä¸‹å¯¼èˆªï¼Œé«˜äº®é¡¹åˆ‡æ¢ |
| `Enter` | CategoryNav focus | é€‰ä¸­å½“å‰é«˜äº®åˆ†ç±»ï¼Œè§¦å‘ SettingsContent é‡æ¸²æŸ“ |
| `Esc` | CategorySearch focus | æ¸…ç©ºæœç´¢æ¡†å†…å®¹ |
| `Ctrl+S` / `âŒ˜S` | SettingsContent focus | `preventDefault` + ä¸è§¦å‘æµè§ˆå™¨ä¿å­˜å¯¹è¯æ¡†ï¼ˆè‡ªåŠ¨ä¿å­˜å·²ç”Ÿæ•ˆï¼‰ |

#### Scenario: â†‘â†“ é”®ç›˜å¯¼èˆªåˆ†ç±»

- **Given** CategoryNav å½“å‰ active åˆ†ç±»ä¸º "é€šç”¨"ï¼ˆç´¢å¼• 0ï¼‰
- **When** ç”¨æˆ·æŒ‰ `â†“` é”® 2 æ¬¡
- **Then** active åˆ†ç±»åˆ‡æ¢è‡³ "AI æœåŠ¡"ï¼ˆç´¢å¼• 3ï¼‰ï¼Œå·¦ä¾§ primary ç«–æ¡è·Ÿéšç§»åŠ¨ï¼›SettingsContent é‡æ¸²æŸ“å±•ç¤º AI æœåŠ¡ section

#### Scenario: Esc æ¸…ç©ºæœç´¢æ¡†

- **Given** CategorySearch è¾“å…¥æ¡†æœ‰ focus ä¸”å†…å®¹ä¸º "agent"
- **When** ç”¨æˆ·æŒ‰ `Esc` é”®
- **Then** æœç´¢æ¡†å†…å®¹æ¸…ç©ºï¼Œåˆ†ç±»åˆ—è¡¨æ¢å¤æ˜¾ç¤ºå…¨éƒ¨ 12 é¡¹ï¼Œ"é€šç”¨" ä¿æŒ active

#### Scenario: Ctrl+S ä¸å¼¹å‡ºæµè§ˆå™¨ä¿å­˜å¯¹è¯æ¡†

- **Given** SettingsContent ä»»æ„æŽ§ä»¶èŽ·å¾— focus
- **When** ç”¨æˆ·æŒ‰ `Ctrl+S`ï¼ˆmacOS `âŒ˜S`ï¼‰
- **Then** `event.preventDefault()` é˜»æ­¢æµè§ˆå™¨é»˜è®¤ä¿å­˜è¡Œä¸ºï¼Œä¸å¼¹å‡ºä¿å­˜å¯¹è¯æ¡†ï¼Œæ— ä»»ä½•å‰¯ä½œç”¨

---

### Requirement: REQ-SETTINGS-SOURCE-01 â€” è§†è§‰è¯æ®ç›®å½• + é‡æ¸²æŸ“ä¼ æ’­ < 100ms

æ‰€æœ‰ Settings ç›¸å…³è§†è§‰è¯æ®ï¼ˆæˆªå›¾ï¼‰è½ç›˜åˆ° `docs/verifications/settings/` ç›®å½•ï¼›é…ç½®å˜æ›´ï¼ˆPUTï¼‰æˆåŠŸåŽï¼Œreact-query invalidate + refetch + æŽ§ä»¶ UI é‡æ¸²æŸ“ æ€»ä¼ æ’­å»¶è¿Ÿ < 100msï¼ˆP95ï¼‰ã€‚

#### Scenario: PUT æˆåŠŸåŽ 100ms å†… UI åæ˜ 

- **Given** Toggle å½“å‰æ˜¾ç¤º `false`
- **When** `PUT /api/v1/config/agent.failover` body `{"value":"true"}` åœ¨ t=0 è¿”å›ž 200
- **Then** åœ¨ t=100ms å†… Toggle dot ä½ç½®å·²å®Œæˆåˆ‡æ¢ï¼ˆ`right-0.5`ï¼‰ã€å®¹å™¨èƒŒæ™¯å˜ `bg-primary`ã€StatusBar æ–‡æœ¬æ¢å¤ "è®¾ç½®å·²è‡ªåŠ¨ä¿å­˜"

#### Scenario: è§†è§‰è¯æ® PNG è½ç›˜åˆ° docs/verifications/settings/

- **Given** Settings é¡µé¢å·²å®žçŽ°ä¸”éªŒæ”¶é˜¶æ®µéœ€æä¾›æˆªå›¾
- **When** é€šè¿‡ Chrome headless `--screenshot` æŠ“å– default / hover / active / empty-search / error-backend äº”æ€
- **Then** è¾“å‡º PNG æ–‡ä»¶ä½äºŽ `docs/verifications/settings/{YYYY-MM-DD}-{state}.png`ï¼Œæ–‡ä»¶æ»¡è¶³ PNG magicï¼ˆå‰ 8 å­—èŠ‚ `b'\x89PNG\r\n\x1a\n'`ï¼‰+ å¤§å° â‰¥ 5000 bytes + ä¿®æ”¹æ—¶é—´åœ¨æœ€è¿‘ 7 å¤©å†…

---

## Invariants

- **INV-SET-01**: ä»»ä½• PUT è¯·æ±‚ `value` å¿…é¡»æ˜¯åˆæ³• JSON å­—ç¬¦ä¸²ï¼Œå¦åˆ™è¿”å›ž 400
- **INV-SET-02**: agent LLM é»˜è®¤é¡¹ä¿®æ”¹åŽï¼Œagent é‡è¿žæ—¶è‡ªåŠ¨ç”Ÿæ•ˆï¼ˆæ— éœ€é‡å¯ Python sidecarï¼‰ï¼Œä¸”ä¸ç›´æŽ¥è¯»å– `ai_service_keys` è¡¨ï¼ˆä¸Ž Key æ± è§£è€¦ï¼‰
- **INV-SET-03**: `POST /api/v1/config/bulk` å¿…é¡»æ˜¯åŽŸå­äº‹åŠ¡â€”â€”å…¨éƒ¨æˆåŠŸæˆ–å…¨éƒ¨å›žæ»šï¼Œä¸å…è®¸éƒ¨åˆ†å†™å…¥
- **INV-SET-04**: `system_settings` è¡¨çš„ä¸»é”®æ˜¯ `key`ï¼ˆTEXT UNIQUEï¼‰ï¼Œä¸å…è®¸é‡å¤ keyï¼ŒPUT è‡ªåŠ¨ upsert

---

## Acceptance

1. **CRUD ç«¯ç‚¹é¦–è½®é€šè¿‡**: `GET/PUT/DELETE /api/v1/config/{key}` å’Œ `POST /api/v1/config/bulk` å…¨éƒ¨ 4 ä¸ªç«¯ç‚¹åœ¨ curl éªŒè¯ä¸­è¿”å›žæ­£ç¡® HTTP çŠ¶æ€ç å’Œ JSON bodyï¼ˆ404 / 400 / 200 å…¨è¦†ç›–ï¼‰
2. **reload ä¸ä¸¢**: é€šè¿‡ Settings UI ä¿®æ”¹ä»»æ„é…ç½®é¡¹ â†’ ç¡¬åˆ·æ–°ï¼ˆF5ï¼‰â†’ å€¼ä¿æŒä¸å˜ï¼ˆæ¥æºä¸º system_settings è¡¨ï¼Œéž localStorageï¼‰
3. **è·¨æ ‡ç­¾é¡µåŒæ­¥ â‰¤ 500ms**: ä¸¤ä¸ªæµè§ˆå™¨æ ‡ç­¾é¡µåŒæ—¶æ‰“å¼€ Settings â†’ æ ‡ç­¾é¡µ A ä¿®æ”¹ â†’ æ ‡ç­¾é¡µ B åœ¨ 500ms å†… UI è‡ªåŠ¨æ›´æ–°ä¸ºæ–°å€¼
4. **agent é‡è¿žç”Ÿæ•ˆ**: ä¿®æ”¹ `agent.default_model` â†’ agent æ‰§è¡Œ reconnectï¼ˆæ— éœ€é‡å¯ Python sidecarï¼‰â†’ agent ä½¿ç”¨æ–° model åå‘èµ· LLM è¯·æ±‚

---

## Closure Checklist

> æ¥æº: define.md Â§Closure

| # | äº§å‡ºç‰© | ç±»åž‹ | çŠ¶æ€ |
|---|--------|------|------|
| 1 | `backend/src/modules/settings/routes.rs` | æºç  | âœ… |
| 2 | `backend/src/modules/settings/services.rs` | æºç  | âœ… |
| 3 | `backend/src/modules/settings/types.rs` | æºç  | âœ… |
| 4 | `frontend/src/pages/SystemSettingsPage.tsx` | æºç  | âœ… |
| 5 | `frontend/src/stores/useAppConfigStore.ts`ï¼ˆä¿®æ”¹ï¼‰ | æºç  | âœ… |
| 6 | 4 REST endpoint å¥‘çº¦éªŒè¯ | æµ‹è¯• | âœ… |
| 7 | system_settings è¡¨ï¼ˆmigration 012ï¼Œå·²å­˜åœ¨ï¼‰ | DB | âœ… |
| 8 | éªŒæ”¶é€šè¿‡ï¼šè®¾ç½®å˜æ›´ live ç”Ÿæ•ˆ + reload ä¸ä¸¢ + è·¨æ ‡ç­¾é¡µåŒæ­¥ | éªŒæ”¶ | âœ… |

---

## E2E Checklist

- [x] **Playwright: å•é¡µ CRUD é—­çŽ¯** â€” æ‰“å¼€ Settings â†’ ä¿®æ”¹ `agent.default_model` â†’ ç¡®è®¤ UI å±•ç¤ºæ–°å€¼ â†’ F5 reload â†’ ç¡®è®¤å€¼ä¸å˜
- [x] **Playwright: è·¨æ ‡ç­¾é¡µåŒæ­¥** â€” ä¸¤ä¸ª tab æ‰“å¼€ Settings â†’ tab A ä¿®æ”¹ `ui.theme` â†’ tab B çš„ UI åœ¨ 500ms å†…è‡ªåŠ¨æ›´æ–°
- [x] **Playwright: bulk å†™å…¥ + äº‹åŠ¡å›žæ»š** â€” `POST /api/v1/config/bulk` å« 3 æ¡åˆæ³•é…ç½® â†’ éªŒè¯ 3 æ¡å…¨éƒ¨å¯ GETï¼›å†å‘ä¸€æ¡å«éžæ³• JSON çš„ bulk â†’ éªŒè¯ 0 æ¡å†™å…¥ï¼ŒåŽŸæœ‰ 3 æ¡ä¸å—å½±å“
- [x] **Playwright: agent é‡è¿žç”Ÿæ•ˆ** â€” ä¿®æ”¹ `agent.default_model` â†’ è§¦å‘ agent reconnectï¼ˆæˆ– disconnect/reconnectï¼‰â†’ éªŒè¯ agent ä¸‹ä¸€æ¬¡ LLM è¯·æ±‚ä½¿ç”¨æ–° model å

---

> **å®¡æ‰¹é—¨ç¦**: âœ… Spec å®Œæ•´ â€” 4 Requirements / 9 Scenarios / 4 Invariants / 4 Acceptance / 4 E2E / Closure Checklist 8 é¡¹ + ADDED Requirements 16 æ¡ / 33 Scenariosï¼ˆprototype åæŽ¨ï¼‰