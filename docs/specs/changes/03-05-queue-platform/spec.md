---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 03-05-queue-platform — 队列平台

> 纯产品规格，不包含技术实现细节。设计决策见 `design.md`。

---

## 1. 通用队列平台

### 1.1 GenericTask 联合类型

```typescript
type TaskKind = 'task' | 'model' | 'asset' | 'diagnostic';

interface GenericTask<TaskKind, TaskPayload> {
  id: string;
  kind: TaskKind;
  payload: TaskPayload;
  status: TaskStatus;
  progress: number;       // 0-100
  createdAt: string;
  updatedAt: string;
}
```

### 1.2 4 种差异化 Payload

| Payload                 | 关键字段                                                   |
| ----------------------- | -------------------------------------------------------- |
| `TaskPayload`           | 通用任务载荷                                                |
| `ModelDownloadPayload`  | `modelId`, `size`, `speed`, `ETA`, `checksum`, `targetPath` |
| `AssetProcessPayload`   | 资产处理载荷（编码、缩略图、元数据提取）                          |
| `DiagnosticCollectPayload` | 诊断数据收集载荷                                           |

---

## 2. API 端点

### 2.1 模块任务端点（4 module × 5 端点）

| Method   | Endpoint                    | 说明        |
| -------- | --------------------------- | ---------- |
| `GET`    | `/api/{module}/tasks`       | 任务列表（支持参数过滤） |
| `POST`   | `/api/{module}/tasks`       | 创建任务      |
| `DELETE` | `/api/{module}/tasks/:id`   | 删除任务      |

其中 `module` ∈ { `task`, `model`, `asset`, `diagnostic` }。

### 2.2 单任务操作

| Method   | Endpoint                              | 说明   |
| -------- | ------------------------------------- | ---- |
| `POST`   | `/api/{module}/tasks/:id/cancel`      | 取消   |
| `POST`   | `/api/{module}/tasks/:id/retry`       | 重试   |
| `POST`   | `/api/{module}/tasks/:id/pause`       | 暂停   |
| `POST`   | `/api/{module}/tasks/clear`           | 批量清除 |

### 2.3 参数过滤

`GET /api/task/tasks` 支持以下查询参数：

- `status` — 按状态过滤
- `kind` — 按 TaskKind 过滤
- `sort` — 排序字段
- `limit` / `offset` — 分页

---

## 3. SSE 实时推送

### 3.1 事件矩阵（4 module × 8 事件 = 32 事件）

| 事件              | 说明         |
| ----------------- | ---------- |
| `created`         | 任务创建       |
| `progress`        | 进度更新       |
| `status`          | 状态变更       |
| `completed`       | 任务完成       |
| `failed`          | 任务失败       |
| `cancelled`       | 任务取消       |
| `paused`          | 任务暂停       |
| `batch-update`    | 批量状态更新     |

### 3.2 命名规范

- **主格式**：camelCase（如 `modelDownloadProgress`）
- **兼容别名**：snake_case（如 `model_download_progress`）

### 3.3 SSE 端点

- `GET /api/tasks/stream` — 聚合流，推送所有模块任务事件

---

## 4. 任务状态机

```
              ┌─────────┐
              │ pending │
              └────┬────┘
                   │
              ┌────▼────┐
        ┌─────│ running │─────┐
        │     └────┬────┘     │
   ┌────▼───┐ ┌───▼────┐ ┌───▼──────┐
   │ paused │ │completed│ │  failed  │
   └───┬────┘ └────────┘ └──────────┘
       │
       └──▶ running（恢复）
       
   running → cancelling（边界态）→ cancelled
```

**7 状态**：`pending` → `running` → `completed` / `failed` / `cancelled` / `paused`（含 `cancelling` 边界态）。

**合法转换**：
- pending → running, cancelled
- running → completed, failed, paused, cancelling
- paused → running, cancelled
- cancelling → cancelled
- cancelled → (终态)
- completed → (终态)
- failed → retry → pending

---

## 5. 前端队列视图

### 5.1 双 Store

| Store                       | 职责                              | 持久化    |
| --------------------------- | --------------------------------- | ------ |
| `useQueueStore`             | 任务数据管理 + 乐观更新（snapshot/rollback） | 否      |
| `useTaskPlatformSortStore`  | 排序/过滤状态                        | localStorage |

### 5.2 3 种视图模式

| 视图       | 行为               |
| -------- | ---------------- |
| grouped  | 按 module 分组展示    |
| switcher | 单 module 切换，一次只看一个 |
| mixed    | 统一混合列表，不区分 module |

### 5.3 6 视觉 emoji

| 状态        | emoji |
| --------- | ----- |
| running   | 🔵    |
| pending   | 🟡    |
| completed | 🟢    |
| failed    | 🔴    |
| paused    | ⏸️    |
| cancelled | ⚫    |

### 5.4 4 批量按钮

- 暂停全部
- 取消全部
- 重试失败项
- 清除已完成

### 5.5 6 视图状态（互斥派生）

per-module × 4（task/model/asset/diagnostic）+ 整体 × 4（全部视图）。

状态互斥：同一时刻仅一个状态生效。

---

## 6. 接入标准

### 6.1 标准文档 5 段必含

每个接入队列平台的模块文档必须包含：

1. 核心设计模式
2. 数据模型
3. 状态机
4. SSE 事件
5. UI 组件

### 6.2 mock-first 模式

- 后端 Accept 前 → 前端走 mock 数据
- contract test 优先使用 mock

---

## 7. 不变量

| #   | 不变量              | 说明                              |
| --- | ---------------- | ------------------------------- |
| 1   | 排序持久化            | 用户选择的排序方式在刷新后保持                |
| 2   | SSE 延迟 < 16ms    | 单事件推送延迟不超过 16ms（约一帧）           |
| 3   | 乐观更新一致性          | snapshot/rollback 机制确保失败回滚后状态一致  |
| 4   | 空数据判定            | 无任务时展示空状态，不展示空列表              |
| 5   | 切 Tab 关闭 SSE      | 离开队列视图时关闭 SSE 连接               |
| 6   | 状态机合法            | 所有状态转换必须符合状态机定义               |
| 7   | 视图状态互斥           | 同一时刻只有一个视图状态生效               |
| 8   | 跨模块命名空间隔离        | 各 module 的事件/端点命名不冲突           |
| 9   | 持久化 key 唯一性      | localStorage key 不与系统其他模块冲突     |

---

## 8. ADDED Requirementsï¼ˆåŽŸåž‹åæŽ¨è¡¥å…¨ï¼‰

> **å˜æ›´èŒƒå›´**: åŸºäºŽ `queue-platform.html` åŽŸåž‹ + `prototypes/ui-ux-logic.md` åæŽ¨çš„ ADDED Requirementsï¼Œè¦†ç›–çŠ¶æ€æœºè½¬æ¢æ¡ä»¶ã€é”™è¯¯è¾¹ç•Œã€æŒä¹…åŒ–è¯­ä¹‰ã€å¹¶å‘çº¦æŸã€API è¡Œä¸º 6 ç±»ç¼ºå£ã€‚
> **å‘½åç©ºé—´**: `REQ-QPLATFORM-{CATEGORY}-{NN}`ï¼ŒCATEGORY âˆˆ { UI, STORE, BE, STATE, ERR, SSE, STATE_MACHINE, AGGREGATE, CANCEL, RETRY, PAUSE, OPTIMISTIC }ã€‚

### Requirement: REQ-QPLATFORM-STATE_MACHINE-01 â€” 7 æ€çŠ¶æ€æœºè½¬æ¢å®ˆå«ï¼ˆçŠ¶æ€æœºï¼‰

ä»»åŠ¡çŠ¶æ€æœºæ‰€æœ‰è½¬æ¢å¿…é¡»ç”±å®ˆå«å‡½æ•° `canTransition(from, to)` é›†ä¸­åˆ¤å®šï¼Œæœªåœ¨åˆæ³•è½¬æ¢è¡¨ä¸­çš„è¿ç§»ä¸€å¾‹æ‹’ç»ã€‚

#### Scenario: running â†’ completed åˆæ³•è½¬æ¢

- **GIVEN** ä»»åŠ¡å½“å‰çŠ¶æ€ `running`
- **WHEN** SSE æŽ¨é€ `status: completed` äº‹ä»¶
- **THEN** `canTransition('running', 'completed')` è¿”å›ž `true`
- **AND** `tasks.set(id, { ...task, status: 'completed', updatedAt: now })` å†™å…¥
- **AND** å¡ç‰‡ç§»å…¥"å·²å®Œæˆ"åˆ†åŒº

#### Scenario: running â†’ cancelling è¾¹ç•Œæ€æ­£ç¡®è§¦å‘

- **GIVEN** ä»»åŠ¡å½“å‰çŠ¶æ€ `running`
- **WHEN** ç”¨æˆ·ç‚¹å‡»å¡ç‰‡ã€Œå–æ¶ˆã€æŒ‰é’®
- **THEN** `canTransition('running', 'cancelling')` è¿”å›ž `true`
- **AND** å¡ç‰‡çŠ¶æ€ç«‹å³å˜ `cancelling`ï¼ˆä¹è§‚æ›´æ–°ï¼‰
- **AND** æŒ‰é’®å…¨éƒ¨ disabledï¼Œæ˜¾ç¤º spinnerã€Œå–æ¶ˆä¸­...ã€

#### Scenario: cancelling â†’ cancelled ç»ˆæ€å°å£

- **GIVEN** ä»»åŠ¡å½“å‰çŠ¶æ€ `cancelling`
- **WHEN** SSE æŽ¨é€ `cancelled` äº‹ä»¶
- **THEN** `canTransition('cancelling', 'cancelled')` è¿”å›ž `true`
- **AND** `cancelled` ä¸ºç»ˆæ€ï¼Œ`canTransition('cancelled', X)` å¯¹æ‰€æœ‰ X è¿” `false`

#### Scenario: failed â†’ retry â†’ pending é‡å…¥åˆæ³•

- **GIVEN** ä»»åŠ¡å½“å‰çŠ¶æ€ `failed`
- **WHEN** ç”¨æˆ·ç‚¹å‡»å¡ç‰‡ã€Œé‡è¯•ã€æŒ‰é’®
- **THEN** `canTransition('failed', 'pending')` è¿”å›ž `true`ï¼ˆç» retry é€šé“ï¼‰
- **AND** ä»»åŠ¡é‡æ–°è¿›å…¥ pending é˜Ÿåˆ—ï¼Œé‡æ–°åˆ†é…åºå·

#### Scenario: éžæ³•è½¬æ¢è¢«æ‹’ç»ï¼ˆcompleted â†’ runningï¼‰

- **GIVEN** ä»»åŠ¡å½“å‰çŠ¶æ€ `completed`ï¼ˆç»ˆæ€ï¼‰
- **WHEN** åŽç«¯æŽ¨é€å¼‚å¸¸äº‹ä»¶å°è¯•å°†å…¶æ¢å¤ä¸º `running`
- **THEN** `canTransition('completed', 'running')` è¿”å›ž `false`
- **AND** å¡ç‰‡ä¿æŒ `completed`ï¼Œå‰ç«¯æ‰“å° warn æ—¥å¿—ä½†ä¸æŠ›é”™

#### Scenario: 7 æ€å®Œæ•´è¦†ç›–æ–­è¨€

- **GIVEN** çŠ¶æ€æœºå®šä¹‰åœ¨ `state-machine.ts`
- **WHEN** å•å…ƒæµ‹è¯•éåŽ† 7Ã—7 è½¬æ¢çŸ©é˜µ
- **THEN** åˆæ³•è½¬æ¢æ•° = 8ï¼ˆpendingâ†’running/cancelled, runningâ†’completed/failed/paused/cancelling, pausedâ†’running/cancelled, cancellingâ†’cancelled, failedâ†’pendingï¼‰
- **AND** éžæ³•è½¬æ¢æ•° = 49 âˆ’ 8 = 41ï¼Œå…¨éƒ¨è¿”å›ž `false`

### Requirement: REQ-QPLATFORM-OPTIMISTIC-01 â€” ä¹è§‚æ›´æ–° snapshot/rollback ä¸€è‡´æ€§ï¼ˆä¹è§‚æ›´æ–°ï¼‰

æ‰€æœ‰å•ä»»åŠ¡æ“ä½œï¼ˆcancel/retry/pauseï¼‰å¿…é¡»èµ°ã€Œsnapshot â†’ ä¹è§‚å†™ â†’ SSE ç¡®è®¤ã€ä¸‰æ®µï¼Œå¤±è´¥æ—¶ä¸¥æ ¼ rollback åˆ° snapshotã€‚

#### Scenario: å¿«ç…§é‡‡é›†æ—¶åº

- **GIVEN** ä»»åŠ¡ `task_001` å½“å‰çŠ¶æ€ `running`
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œå–æ¶ˆã€
- **THEN** Step 1ï¼š`taskSnapshots.set('task_001', structuredClone(currentTask))` åœ¨å˜æ›´å‰æ‰§è¡Œ
- **AND** Step 2ï¼šlocal task ç«‹å³æ”¹ä¸º `status: 'cancelling'` + `updatedAt: now`
- **AND** Step 3ï¼š`POST /api/task/tasks/task_001/cancel` å‘é€

#### Scenario: SSE ç¡®è®¤åŽæ¸…ç†å¿«ç…§

- **GIVEN** `task_001` å¿«ç…§å­˜åœ¨ï¼Œä¹è§‚å†™ä¸º `cancelling`
- **WHEN** SSE æŽ¨é€ `cancelled` äº‹ä»¶åˆ°è¾¾
- **THEN** `taskSnapshots.delete('task_001')` æ‰§è¡Œ
- **AND** local task æ›´æ–°ä¸º `status: 'cancelled'`ï¼Œä¸ŽåŽç«¯ä¸€è‡´

#### Scenario: è¯·æ±‚å¤±è´¥è§¦å‘ rollback

- **GIVEN** `task_001` å¿«ç…§å­˜åœ¨ï¼Œä¹è§‚å†™ä¸º `cancelling`
- **WHEN** `POST /cancel` è¿”å›ž 5xx æˆ–è¶…æ—¶
- **THEN** `tasks.set('task_001', taskSnapshots.get('task_001'))` æ¢å¤
- **AND** `taskSnapshots.delete('task_001')` æ¸…ç†
- **AND** sonner toast å¼¹å‡ºã€Œå–æ¶ˆå¤±è´¥ï¼š{reason}ã€(error çº§åˆ«)

#### Scenario: åŽç«¯ 409 Conflict ä¼˜å…ˆäºŽä¹è§‚

- **GIVEN** ä¹è§‚å†™ä¸º `cancelling`
- **WHEN** åŽç«¯è¿”å›ž `409 Conflict`ï¼ˆä»»åŠ¡å·²è¢« SSE æŽ¨é€ä¸º completedï¼‰
- **THEN** local task **ä¸** rollback åˆ° snapshot
- **AND** åŽç«¯è¿”å›žçš„æœ€æ–° task å®Œæ•´è¦†ç›– localï¼ˆå« progress/status/updatedAtï¼‰
- **AND** å¡ç‰‡ä»Ž cancelled è·³è½¬è‡³ completed åˆ†åŒº

#### Scenario: snapshot Map ä¸Šé™ä¿æŠ¤

- **GIVEN** `taskSnapshots` Map é•¿åº¦ = 50
- **WHEN** ç¬¬ 51 æ¬¡æ“ä½œ snapshot å†™å…¥
- **THEN** Map ä»ä¿æŒ 50 æ¡ä¸Šé™ï¼ˆFIFO é€å‡ºæœ€æ—§ï¼‰
- **AND** å†…å­˜å ç”¨ < 1MBï¼ˆtask payload ä¸Šé™ 20KB Ã— 50ï¼‰

### Requirement: REQ-QPLATFORM-SSE-01 â€” SSE æ–­è¿žé‡è¿žä¸Ž 16ms å»¶è¿Ÿï¼ˆSSEï¼‰

èšåˆæµ `GET /api/tasks/stream` å¿…é¡»æ»¡è¶³å•äº‹ä»¶å»¶è¿Ÿ < 16msï¼Œä¸”å…·å¤‡è‡ªåŠ¨é‡è¿ž + 3 æ¬¡é‡è¯•ä¸Šé™ + æ‰‹åŠ¨æ¢å¤ã€‚

#### Scenario: å•äº‹ä»¶å»¶è¿Ÿ < 16ms

- **GIVEN** SSE è¿žæŽ¥å·²å»ºç«‹ï¼ˆ`sseStatus = 'connected'`ï¼‰
- **WHEN** åŽç«¯æŽ¨é€ `progress` äº‹ä»¶
- **THEN** EventSource å›žè°ƒåœ¨ < 16ms å†…è§¦å‘ï¼ˆçº¦ 1 å¸§ 60FPSï¼‰
- **AND** è¿›åº¦æ¡æ›´æ–°æ— æ„ŸçŸ¥å¡é¡¿

#### Scenario: 5s è‡ªåŠ¨é‡è¿ž

- **GIVEN** `sseStatus = 'disconnected'`
- **WHEN** `reconnectAttempts < 3`
- **THEN** 5s å€’è®¡æ—¶æ˜¾ç¤ºåœ¨ SseReconnectBannerï¼ˆé»„è‰²èƒŒæ™¯ï¼‰
- **AND** å€’è®¡æ—¶ä¸º 0 â†’ `EventSource(url)` é‡è¿ž
- **AND** `reconnectAttempts += 1`

#### Scenario: 3 æ¬¡å¤±è´¥å‡çº§ä¸ºçº¢è‰² banner

- **GIVEN** `reconnectAttempts = 3` ä¸”ä» `disconnected`
- **WHEN** ç¬¬ 3 æ¬¡é‡è¿žå¤±è´¥
- **THEN** Banner åˆ‡æ¢ä¸ºçº¢è‰²èƒŒæ™¯ + æ–‡æ¡ˆã€Œæ— æ³•è¿žæŽ¥æœåŠ¡ã€
- **AND** è‡ªåŠ¨é‡è¿žåœæ­¢ï¼Œä»…ä¿ç•™æ‰‹åŠ¨ã€Œé‡è¿žã€æŒ‰é’®
- **AND** æ‰‹åŠ¨ç‚¹å‡» â†’ `reconnectAttempts = 0` + é‡æ–°è¿›å…¥ 5s å€’è®¡æ—¶

#### Scenario: åˆ‡ Tab å…³é—­ SSE

- **GIVEN** ç”¨æˆ·åœ¨ `/queue` è·¯ç”±ï¼ŒSSE è¿žæŽ¥æ´»è·ƒ
- **WHEN** ç”¨æˆ·åˆ‡åˆ° `/assets` æˆ– `/models`
- **THEN** `useQueueStore.disconnectSSE()` åœ¨ `useEffect cleanup` ä¸­è°ƒç”¨
- **AND** `EventSource.close()` æ‰§è¡Œï¼Œè¿žæŽ¥é‡Šæ”¾
- **AND** `sseStatus = 'disconnected'`ï¼Œè¿”å›žé˜Ÿåˆ—é¡µæ—¶é‡æ–°å»ºç«‹

#### Scenario: 100ms æ‰¹é‡åˆå¹¶ progress äº‹ä»¶

- **GIVEN** åŽç«¯åœ¨ 100ms å†…æŽ¨é€ 5 ä¸ª progress äº‹ä»¶
- **WHEN** EventSource æŽ¥æ”¶
- **THEN** å‰ç«¯é€šè¿‡ `requestAnimationFrame` æˆ– 100ms debounce åˆå¹¶
- **AND** å®žé™…å†™å…¥ store ä»… 1 æ¬¡ï¼Œæœ€ç»ˆ progress = æœ€æ–°å€¼
- **AND** React rerender æ¬¡æ•° â‰¤ 1

### Requirement: REQ-QPLATFORM-STORE-01 â€” åŒ Store æŒä¹…åŒ–è¯­ä¹‰ä¸Žé»˜è®¤å€¼ï¼ˆSTOREï¼‰

`useQueueStore` ä¸Ž `useTaskPlatformSortStore` å¿…é¡»åˆ†åˆ«æ‰¿æ‹…è¿è¡Œæ—¶æ€ä¸Žè§†å›¾æ€ï¼ŒæŒä¹…åŒ– key å”¯ä¸€ä¸”é»˜è®¤å€¼æ˜Žç¡®ã€‚

#### Scenario: useQueueStore é»˜è®¤ä¸æŒä¹…åŒ–

- **GIVEN** ç”¨æˆ·é¦–æ¬¡è¿›å…¥é˜Ÿåˆ—é¡µ
- **WHEN** `useQueueStore` åˆå§‹åŒ–
- **THEN** `tasks: new Map()` ç©ºé›†åˆ
- **AND** `selectedTaskId: null`
- **AND** `taskSnapshots: new Map()` ç©º
- **AND** `sseStatus: 'connecting'`
- **AND** åˆ·æ–°é¡µé¢åŽ store é‡ç½®ï¼ˆä¸æŒä¹…åŒ–è¿è¡Œæ€ï¼‰

#### Scenario: useTaskPlatformSortStore æŒä¹…åŒ–è§†å›¾æ€

- **GIVEN** ç”¨æˆ·åˆ‡æ¢è§†å›¾æ¨¡å¼ä¸º `switcher`ï¼Œé€‰æ‹© `module: model`ï¼Œåº”ç”¨ `statusFilter: running`
- **WHEN** Zustand `persist` ä¸­é—´ä»¶è§¦å‘
- **THEN** å†™å…¥ `localStorage`ï¼Œkey = `aigc-queue-sort-store-v1`
- **AND** åºåˆ—åŒ–ä¸º `{ viewMode, activeModule, statusFilter, typeFilter }`
- **AND** é¡µé¢åˆ·æ–°åŽä»Ž localStorage æ¢å¤ï¼ŒUI çŠ¶æ€ä¸€è‡´

#### Scenario: æŒä¹…åŒ– key å”¯ä¸€æ€§

- **GIVEN** é¡¹ç›®å†… 5+ æ¨¡å—ä½¿ç”¨ localStorage
- **WHEN** æ‰«ææ‰€æœ‰ `localStorage.setItem` è°ƒç”¨
- **THEN** queue sort store key = `aigc-queue-sort-store-v1` ä¸ä¸Žå…¶ä»–æ¨¡å—å†²çª
- **AND** diagnostic store key = `aigc-diagnostic-store-v1` ä¸å†²çªï¼ˆå·²å­˜åœ¨ï¼‰

#### Scenario: localStorage ä¸å¯ç”¨é™çº§

- **GIVEN** æµè§ˆå™¨ç¦ç”¨ localStorageï¼ˆéšç§æ¨¡å¼æˆ–é…é¢è€—å°½ï¼‰
- **WHEN** `persist` ä¸­é—´ä»¶æ£€æµ‹ `localStorage === undefined`
- **THEN** é™é»˜é™çº§ä¸ºå†…å­˜æ¨¡å¼ï¼ˆin-memory storeï¼‰
- **AND** å†™å…¥é™é»˜å¤±è´¥ä½†ä¸æŠ›é”™
- **AND** åŠŸèƒ½ç»§ç»­è¿è¡Œï¼Œä»…ä¸è·¨åˆ·æ–°ä¿ç•™

#### Scenario: StickySectionHeader æŠ˜å çŠ¶æ€ sessionStorage éš”ç¦»

- **GIVEN** ç”¨æˆ·æŠ˜å "å·²å®Œæˆ"åˆ†åŒº
- **WHEN** æŠ˜å çŠ¶æ€å†™å…¥
- **THEN** key = `queue-fold-state-v1`ï¼ˆsessionStorageï¼Œä¼šè¯çº§ï¼‰
- **AND** å…³é—­ Tab åŽä¸‹æ¬¡æ‰“å¼€æ¢å¤æœªæŠ˜å 
- **AND** åŒ Tab å†…å¤šä¸ªçª—å£ä¸å…±äº«

### Requirement: REQ-QPLATFORM-AGGREGATE-01 â€” 4 æ¨¡å—ä»»åŠ¡èšåˆä¸ŽæŽ’åºï¼ˆAGGREGATEï¼‰

`GET /api/tasks/stream` èšåˆæµå¿…é¡»åˆå¹¶ 4 moduleï¼ˆtask/model/asset/diagnosticï¼‰äº‹ä»¶ï¼Œå‰ç«¯èšåˆç­–ç•¥å¯é…ç½®ã€‚

#### Scenario: 4 module äº‹ä»¶å‘½åç©ºé—´éš”ç¦»

- **GIVEN** åŽç«¯æŽ¨é€ `modelDownloadProgress` ä¸Ž `taskCreated` ä¸¤ä¸ªäº‹ä»¶
- **WHEN** EventSource æŽ¥æ”¶
- **THEN** ä¸¤ä¸ªäº‹ä»¶å‡åˆ°è¾¾å‰ç«¯ store
- **AND** æŒ‰ `event.module` å­—æ®µåˆ†å‘åˆ°å¯¹åº” module åˆ†åŒº
- **AND** ä¸å­˜åœ¨ key å†²çªï¼ˆé©¼å³° + snake_case åŒå‘½åå…¼å®¹ï¼‰

#### Scenario: èšåˆæŒ‰ module åˆ†ç»„æŽ’åº

- **GIVEN** `useTaskPlatformSortStore.viewMode = 'grouped'`
- **WHEN** `aggregateTasks(tasks)` è®¡ç®—
- **THEN** è¿”å›ž `{task: [...], model: [...], asset: [...], diagnostic: [...]}` 4 é”®å¯¹è±¡
- **AND** å„åˆ†åŒºå†…æŒ‰ `createdAt DESC` æŽ’åº
- **AND** ç©º module åˆ†åŒºä»æ¸²æŸ“ StickySectionHeaderï¼ˆcount=0ï¼‰

#### Scenario: switcher æ¨¡å¼å• module éš”ç¦»

- **GIVEN** `viewMode = 'switcher'` + `activeModule = 'model'`
- **WHEN** TaskList æ¸²æŸ“
- **THEN** ä»…å±•ç¤º model module ä»»åŠ¡ï¼Œå…¶ä»– 3 module è¿‡æ»¤æŽ‰
- **AND** é¡¶éƒ¨æ˜¾ç¤º ModuleSwitcherï¼ˆ4 tabï¼šðŸ“‹task/ðŸ“¦model/ðŸ“asset/ðŸ”diagnosticï¼‰

#### Scenario: mixed æ¨¡å¼æŒ‰æ—¶é—´ç»Ÿä¸€æŽ’åº

- **GIVEN** `viewMode = 'mixed'`
- **WHEN** TaskList æ¸²æŸ“
- **THEN** 4 module ä»»åŠ¡æŒ‰ `updatedAt DESC` ç»Ÿä¸€æ··åˆå±•ç¤º
- **AND** æ¯è¡Œå·¦ä¾§æ–°å¢ž ModuleTag åˆ—ï¼ˆðŸ“‹è“/ðŸ“¦ç´«/ðŸ“ç»¿/ðŸ”æ©™ï¼‰

### Requirement: REQ-QPLATFORM-CANCEL-01 â€” å–æ¶ˆæ“ä½œç¡®è®¤ä¸Žè¾¹ç•Œï¼ˆCANCELï¼‰

ä»»åŠ¡å–æ¶ˆæ“ä½œå¿…é¡»åŒºåˆ†å•ä»»åŠ¡ vs æ‰¹é‡ï¼Œä¸” cancelling è¾¹ç•Œæ€å¿…é¡»å¯è§ã€‚

#### Scenario: å•ä»»åŠ¡å–æ¶ˆäºŒæ¬¡ç¡®è®¤ï¼ˆå¯é€‰ï¼‰

- **GIVEN** ä»»åŠ¡ä¸º `running` çŠ¶æ€ï¼ˆéž pausedï¼‰
- **WHEN** ç”¨æˆ·ç‚¹å‡»å¡ç‰‡ã€Œå–æ¶ˆã€æŒ‰é’®ï¼ˆä¸€æ¬¡ç‚¹å‡»ï¼‰
- **THEN** ç«‹å³æ‰§è¡Œå–æ¶ˆï¼ˆæ— äºŒæ¬¡ç¡®è®¤å¼¹çª—ï¼Œå› æœ‰ cancelling è¾¹ç•Œæ€å¯é€†ï¼‰
- **AND** å¡ç‰‡æ˜¾ç¤ºã€Œå–æ¶ˆä¸­...ã€spinnerï¼ŒæŒ‰é’® disabled

#### Scenario: æ‰¹é‡å–æ¶ˆç¡®è®¤å¯¹è¯æ¡†

- **GIVEN** Toolbarã€Œå–æ¶ˆå…¨éƒ¨ã€æŒ‰é’®å­˜åœ¨
- **WHEN** ç”¨æˆ·ç‚¹å‡»
- **THEN** Confirm Dialog å¼¹å‡ºã€Œç¡®è®¤å–æ¶ˆå…¨éƒ¨ X ä¸ªè¿›è¡Œä¸­ä»»åŠ¡ï¼Ÿæ­¤æ“ä½œä¸å¯æ’¤é”€ã€
- **AND** å–æ¶ˆç¡®è®¤ â†’ POST `/api/task/tasks/clear?status=running` å‘é€
- **AND** å–æ¶ˆç¡®è®¤ â†’ Dialog å…³é—­ï¼ŒæŒ‰é’®æ¢å¤

#### Scenario: å–æ¶ˆç»ˆæ€ä¸å¯å†æ“ä½œ

- **GIVEN** ä»»åŠ¡å·²å˜ `cancelled` ç»ˆæ€
- **WHEN** ç”¨æˆ· hover å¡ç‰‡
- **THEN** ã€Œé‡è¯•ã€æŒ‰é’®å¯è§ï¼ˆå…è®¸ä»Žç»ˆæ€æ¢å¤ï¼‰ï¼Œã€Œæš‚åœ/å–æ¶ˆã€æŒ‰é’®éšè—

### Requirement: REQ-QPLATFORM-RETRY-01 â€” é‡è¯•ç­–ç•¥ä¸Žå¹¶å‘ä¸Šé™ï¼ˆRETRYï¼‰

ä»»åŠ¡é‡è¯•å¿…é¡»æ”¯æŒå¤±è´¥é¡¹æ‰¹é‡é‡è¯•ï¼Œä¸”å¹¶å‘ä¸Šé™é¿å…åŽç«¯é›ªå´©ã€‚

#### Scenario: å•ä»»åŠ¡é‡è¯•

- **GIVEN** ä»»åŠ¡çŠ¶æ€ `failed`ï¼Œé”™è¯¯æè¿°å¯è§
- **WHEN** ç”¨æˆ·ç‚¹å‡»å¡ç‰‡ã€Œé‡è¯•ã€æŒ‰é’®
- **THEN** `POST /api/{module}/tasks/{id}/retry` å‘é€
- **AND** ä»»åŠ¡çŠ¶æ€å˜ `pending`ï¼ˆé‡å…¥é˜Ÿåˆ—ï¼‰
- **AND** å¡ç‰‡ä»Žã€Œå¤±è´¥ã€åˆ†åŒºç§»å…¥å¯¹åº”æ¨¡å—åˆ†åŒº

#### Scenario: é‡è¯•å…¨éƒ¨å¤±è´¥é¡¹

- **GIVEN** å­˜åœ¨ 3 æ¡ `failed` ä»»åŠ¡
- **WHEN** ç”¨æˆ·ç‚¹å‡» Toolbarã€Œé‡è¯•å¤±è´¥é¡¹ã€æŒ‰é’®
- **THEN** POST å¾ªçŽ¯ 3 æ¬¡ `/retry`ï¼ˆsequentialï¼Œé¿å…å¹¶å‘é›ªå´©ï¼‰
- **AND** æ‰¹é‡æŒ‰é’®å˜ loading æ€ï¼Œå…¨éƒ¨ disabled
- **AND** å®Œæˆ â†’ toastã€Œå·²é‡è¯• 3 é¡¹ï¼ŒX é¡¹æˆåŠŸ Y é¡¹å¤±è´¥ã€

#### Scenario: completed ä»»åŠ¡ä¸å¯é‡è¯•

- **GIVEN** ä»»åŠ¡çŠ¶æ€ `completed`
- **WHEN** åŽç«¯è¿”å›ž 4xx `Cannot retry completed task`
- **THEN** å‰ç«¯ toast é”™è¯¯æç¤º
- **AND** å¡ç‰‡ä¸æ˜¾ç¤ºã€Œé‡è¯•ã€æŒ‰é’®ï¼ˆUI å±‚æ‹¦æˆªï¼‰

### Requirement: REQ-QPLATFORM-PAUSE-01 â€” æš‚åœ/æ¢å¤è¯­ä¹‰ä¸ŽæŒä¹…åŒ–ï¼ˆPAUSEï¼‰

ä»»åŠ¡æš‚åœå¿…é¡»ä¿ç•™ progress æ•°å€¼ï¼Œæ¢å¤åŽä»Žæ–­ç‚¹ç»§ç»­ã€‚

#### Scenario: æš‚åœä¿ç•™ progress

- **GIVEN** ä»»åŠ¡ `running`ï¼Œ`progress: 60`
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œæš‚åœã€
- **THEN** ä»»åŠ¡å˜ `paused`ï¼Œ`progress` ä»ä¸º 60ï¼ˆä¸é‡ç½®ï¼‰
- **AND** `POST /api/{module}/tasks/{id}/pause` å‘é€
- **AND** æŒ‰é’®æ›¿æ¢ä¸ºã€Œæ¢å¤ã€+ã€Œå–æ¶ˆã€

#### Scenario: æ¢å¤ä»Žæ–­ç‚¹ç»§ç»­

- **GIVEN** ä»»åŠ¡ `paused`ï¼Œ`progress: 60`
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œæ¢å¤ã€
- **THEN** ä»»åŠ¡å˜ `running`ï¼ŒSSE æŽ¨é€ progress ä»Ž 60 ç»§ç»­é€’å¢ž
- **AND** ä¸é‡æ–°ä»Ž 0 å¼€å§‹

#### Scenario: æ‰¹é‡æš‚åœå…¨éƒ¨ running ä»»åŠ¡

- **GIVEN** 3 æ¡ `running` ä»»åŠ¡
- **WHEN** ç”¨æˆ·ç‚¹å‡» Toolbarã€Œæ‰¹é‡æš‚åœã€
- **THEN** POST 3 æ¬¡ `/pause`ï¼ˆsequentialï¼‰
- **AND** å…¨éƒ¨å˜ `paused` åˆ†åŒº
- **AND** sidebar è®¡æ•°ï¼šrunning 3 â†’ 0ï¼Œpaused 0 â†’ 3

### Requirement: REQ-QPLATFORM-ERR-01 â€” é”™è¯¯è¾¹ç•Œä¸Žé™çº§ï¼ˆERRï¼‰

å‰ç«¯å¿…é¡»å¯¹ SSE æ–­è¿žã€æ“ä½œå¤±è´¥ã€5xx åŽç«¯ä¸‰ç±»é”™è¯¯æœ‰æ˜¾å¼è¾¹ç•Œå¤„ç†ã€‚

#### Scenario: SSE æ–­è¿ž banner

- **GIVEN** SSE æ´»è·ƒè¿žæŽ¥æ„å¤–æ–­å¼€
- **WHEN** `EventSource.onerror` è§¦å‘
- **THEN** `sseStatus = 'disconnected'`
- **AND** SseReconnectBanner é¡¶éƒ¨æ»‘å…¥ï¼ˆ300ms easeï¼‰
- **AND** æ˜¾ç¤ºã€Œè¿žæŽ¥å·²æ–­å¼€ Â· å°†åœ¨ 5s åŽé‡è¯•ã€+ æ‰‹åŠ¨ã€Œé‡è¿žã€æŒ‰é’®
- **AND** å€’è®¡æ—¶æ¯ç§’é€’å‡ï¼Œåˆ° 0 è‡ªåŠ¨å°è¯•

#### Scenario: å•ä»»åŠ¡æ“ä½œå¤±è´¥é—ªçƒ + toast

- **GIVEN** ç”¨æˆ·å¯¹ task_001 æ‰§è¡Œ cancelï¼ŒPOST è¿”å›ž 500
- **WHEN** é”™è¯¯å›žè°ƒè§¦å‘
- **THEN** å¡ç‰‡è¡Œ 200ms çº¢è‰²é—ªçƒï¼ˆborder-color #EF4444 â†’ åŽŸè‰²ï¼‰
- **AND** sonner toastï¼ˆerror çº§åˆ«ï¼‰å¼¹å‡ºã€Œæ“ä½œå¤±è´¥ï¼š{reason}ã€
- **AND** rollback åˆ° snapshotï¼Œå¡ç‰‡æ¢å¤ running çŠ¶æ€

#### Scenario: æ‰¹é‡æ“ä½œéƒ¨åˆ†å¤±è´¥

- **GIVEN** æ‰¹é‡æ¸…ç©º 12 æ¡ completedï¼ŒPOST è¿”å›ž 207ï¼ˆéƒ¨åˆ†å¤±è´¥ï¼‰
- **WHEN** å“åº”å¤„ç†
- **THEN** toast åˆ—å‡ºå¤±è´¥é¡¹ ID
- **AND** æä¾›ã€Œé‡è¯•å¤±è´¥é¡¹ã€æŒ‰é’®
- **AND** æˆåŠŸé¡¹å·²ä»Ž UI ç§»é™¤ï¼Œå¤±è´¥é¡¹ä¿æŒ

#### Scenario: åŽç«¯ 5xx é”™è¯¯æ’å›¾

- **GIVEN** `GET /api/task/tasks` è¿”å›ž 503
- **WHEN** TaskList æ¸²æŸ“
- **THEN** åˆ—è¡¨åŒºåŸŸæ˜¾ç¤ºé”™è¯¯æ’å›¾ + ã€ŒæœåŠ¡æš‚æ—¶ä¸å¯ç”¨ã€+ã€Œé‡è¯•ã€æŒ‰é’®
- **AND** Toolbar æŒ‰é’®å˜ disabled

#### Scenario: ä»»åŠ¡åˆ—è¡¨ç©ºæ€

- **GIVEN** æ— ä»»ä½•ä»»åŠ¡ï¼ˆå…¨ module å…¨ statusï¼‰
- **WHEN** TaskList æ¸²æŸ“
- **THEN** ä¸­å¤®æ˜¾ç¤ºç©ºæ€æ’å›¾ï¼ˆinbox å›¾æ ‡ï¼‰
- **AND** æ–‡æ¡ˆã€Œæš‚æ— ä»»åŠ¡ã€+ CTA æŒ‰é’®ã€Œåˆ›å»ºç¬¬ä¸€ä¸ªä»»åŠ¡ã€

#### Scenario: æŸåˆ†ç±»ä¸ºç©ºä½†å…¶ä»–åˆ†ç±»æœ‰æ•°æ®

- **GIVEN** ã€Œèµ„äº§å¤„ç†ã€åˆ†åŒºå†…ä»»åŠ¡æ•° = 0ï¼Œã€ŒAIç”Ÿæˆã€= 3
- **WHEN** TaskList æ¸²æŸ“
- **THEN** ã€Œèµ„äº§å¤„ç†ã€StickySectionHeader æ­£å¸¸æ˜¾ç¤ºï¼ˆcount badge = 0ï¼‰
- **AND** header ä¸‹æ–¹æ˜¾ç¤ºã€Œæ­¤åˆ†ç»„æš‚æ— ä»»åŠ¡ã€æç¤ºè¡Œ
- **AND** å…¶ä»–åˆ†ç»„ä¸å—å½±å“

### Requirement: REQ-QPLATFORM-UI-01 â€” 6 emoji çŠ¶æ€æŒ‡ç¤ºä¸Žé€‰ä¸­æ€ï¼ˆUIï¼‰

ä»»åŠ¡å¡ç‰‡ 6 è§†è§‰çŠ¶æ€å¿…é¡»ä¸Ž 7 çŠ¶æ€æœºæ˜ å°„ï¼ˆcancelling å¤ç”¨ running emojiï¼‰ï¼Œé€‰ä¸­æ€å¿…é¡»å¯è¯†åˆ«ã€‚

#### Scenario: 6 emoji çŠ¶æ€æ˜ å°„

- **GIVEN** TaskCard æŽ¥æ”¶ `status` prop
- **WHEN** æ¸²æŸ“
- **THEN** `running` â†’ ðŸ”µ è“è‰² loader icon
- **AND** `pending` â†’ ðŸŸ¡ é»„è‰² clock icon
- **AND** `completed` â†’ ðŸŸ¢ ç»¿è‰² check icon
- **AND** `failed` â†’ ðŸ”´ çº¢è‰² x-circle icon
- **AND** `paused` â†’ â¸ï¸ æš‚åœ icon
- **AND** `cancelled` â†’ âš« ç°è‰² icon
- **AND** `cancelling` â†’ å¤ç”¨ ðŸ”µ + spinnerï¼ˆè¾¹ç•Œæ€ï¼‰

#### Scenario: é€‰ä¸­å¡ç‰‡è§†è§‰

- **GIVEN** TaskCard æŽ¥æ”¶ `isSelected = true`
- **WHEN** æ¸²æŸ“
- **THEN** å¡ç‰‡å·¦ä¾§ 2px ç»¿è‰² border + æµ…ç»¿èƒŒæ™¯ï¼ˆprimary-mutedï¼‰
- **AND** RightPanel åŒæ­¥æ›´æ–°ä¸ºè¯¥ä»»åŠ¡è¯¦æƒ…

#### Scenario: TaskCard å–æ¶ˆæ€æ“ä½œæŒ‰é’®ç¦ç”¨

- **GIVEN** ä»»åŠ¡çŠ¶æ€ `cancelling`
- **WHEN** æ¸²æŸ“
- **THEN** ã€Œæš‚åœã€ã€Œå–æ¶ˆã€æŒ‰é’®å…¨éƒ¨ disabledï¼ˆcancelling æ˜¯ä¸å¯ä¸­æ–­è¾¹ç•Œæ€ï¼‰
- **AND** æ˜¾ç¤º spinnerã€Œå–æ¶ˆä¸­...ã€æ–‡æ¡ˆ

### Requirement: REQ-QPLATFORM-BE-01 â€” 4 æ¨¡å— Ã— 5 ç«¯ç‚¹å¥‘çº¦ï¼ˆBEï¼‰

åŽç«¯ API å¿…é¡»ä¸¥æ ¼éµå®ˆ Â§2 ç«¯ç‚¹çŸ©é˜µï¼Œ4 module Ã— 5 ç«¯ç‚¹ = 20 ç«¯ç‚¹ï¼ˆå« clearï¼‰ï¼Œå‚æ•°è¿‡æ»¤æ”¯æŒ 5 ç»´åº¦ã€‚

#### Scenario: 5 ç»´åº¦å‚æ•°è¿‡æ»¤

- **GIVEN** task module å­˜åœ¨ 100 æ¡ä»»åŠ¡
- **WHEN** å®¢æˆ·ç«¯è¯·æ±‚ `GET /api/task/tasks?status=running&kind=aigc&sort=createdAt&limit=20&offset=0`
- **THEN** å“åº” `{success: true, data: {tasks: [...20], total: 100, filtered: N}, request_id: "..."}`
- **AND** 5 å‚æ•°å…¨éƒ¨ç”Ÿæ•ˆï¼ˆstatus/kind/sort/limit/offsetï¼‰

#### Scenario: clear ç«¯ç‚¹ status å¿…å¡«

- **GIVEN** å®¢æˆ·ç«¯è¯·æ±‚ `POST /api/task/tasks/clear`ï¼ˆæ—  body/statusï¼‰
- **WHEN** handler æ ¡éªŒ
- **THEN** å“åº” 400 + `{"success": false, "error": {"code": 40001, "message": "clear å¿…é¡»å¸¦ ?status=<value>"}}`

#### Scenario: å•ç«¯ç‚¹ä¸å­˜åœ¨è¿”å›ž 404

- **GIVEN** å®¢æˆ·ç«¯è¯·æ±‚ `POST /api/diagnostic/tasks/abc/pause`ï¼ˆdiagnostic æ—  pause ç«¯ç‚¹ï¼‰
- **WHEN** handler æ ¡éªŒ
- **THEN** å“åº” 404 + `{"code": 40004, "message": "diagnostic module ä¸æ”¯æŒ pause æ“ä½œ"}`

### Requirement: REQ-QPLATFORM-BE-02 â€” camelCase + snake_case åŒå‘½åå…¼å®¹ï¼ˆBEï¼‰

SSE äº‹ä»¶å¿…é¡»åŒæ—¶æ”¯æŒ camelCase ä¸»æ ¼å¼ä¸Ž snake_case å…¼å®¹åˆ«åï¼Œé¿å…ç ´åæ—§å®¢æˆ·ç«¯ã€‚

#### Scenario: camelCase äº‹ä»¶åˆ°è¾¾

- **GIVEN** åŽç«¯æŽ¨é€ `{event: "modelDownloadProgress", data: {...}}`
- **WHEN** EventSource æŽ¥æ”¶
- **THEN** å®¢æˆ·ç«¯æŒ‰ `modelDownloadProgress` è·¯ç”±åˆ° store æ›´æ–°

#### Scenario: snake_case å…¼å®¹

- **GIVEN** åŽç«¯æŽ¨é€ `{event: "model_download_progress", data: {...}}`ï¼ˆæ—§ç‰ˆå®¢æˆ·ç«¯è®¢é˜…ï¼‰
- **WHEN** EventSource æŽ¥æ”¶
- **THEN** å®¢æˆ·ç«¯è·¯ç”±è¡¨åŒæ—¶å­˜åœ¨ `modelDownloadProgress` â†” `model_download_progress` åŒå‘æ˜ å°„
- **AND** store æ›´æ–°ç­‰ä»·å¤„ç†

#### Scenario: æœªçŸ¥äº‹ä»¶åé™é»˜å¿½ç•¥

- **GIVEN** åŽç«¯æŽ¨é€ `{event: "experimentalNewEvent", data: {...}}`
- **WHEN** å®¢æˆ·ç«¯è·¯ç”±è¡¨æ— æ­¤é”®
- **THEN** `console.warn('Unknown SSE event: experimentalNewEvent')` è¾“å‡º
- **AND** ä¸æŠ›é”™ï¼Œstore ä¸æ›´æ–°

### Requirement: REQ-QPLATFORM-MOCK-01 â€” mock-first æŽ¥å…¥æ¨¡å¼ï¼ˆMOCKï¼‰

æ¨¡å—æŽ¥å…¥é˜Ÿåˆ—å¹³å°æ—¶ mock æ•°æ®å¿…é¡»å…ˆäºŽåŽç«¯å¥‘çº¦ç”Ÿæ•ˆï¼Œcontract test ä¼˜å…ˆç”¨ mock éªŒè¯ã€‚

#### Scenario: åŽç«¯æœªå°±ç»ªæ—¶ mock æ•°æ®ç”Ÿæ•ˆ

- **GIVEN** æ–°æ¨¡å—æŽ¥å…¥ï¼Œå‰ç«¯ store å·²åˆå§‹åŒ–
- **WHEN** `GET /api/{module}/tasks` è¶…æ—¶æˆ– 404
- **THEN** è‡ªåŠ¨ fallback åˆ° `__mocks__/{module}-tasks.json`
- **AND** UI æ­£å¸¸æ¸²æŸ“ï¼ŒBadge æ˜¾ç¤ºã€Œmockã€æ ‡è¯†ï¼ˆåŠé€æ˜Žï¼‰

#### Scenario: åŽç«¯å°±ç»ªåŽè‡ªåŠ¨åˆ‡æ¢çœŸå®žæ•°æ®

- **GIVEN** åŽç«¯ `GET /api/{module}/tasks` è¿”å›ž 200
- **WHEN** ä¸‹ä¸€æ¬¡è¯·æ±‚
- **THEN** çœŸå®žæ•°æ®è¦†ç›– mock
- **AND** ã€Œmockã€Badge æ¶ˆå¤±

#### Scenario: contract test ä¼˜å…ˆ mock

- **GIVEN** æ¨¡å—å¥‘çº¦å®šä¹‰ `contracts/{module}.yaml`
- **WHEN** `npm run test:contract -- --module={module}` æ‰§è¡Œ
- **THEN** æµ‹è¯•ä½¿ç”¨ mock æ•°æ®é©±åŠ¨ï¼Œæ— éœ€å¯åŠ¨åŽç«¯
- **AND** éªŒè¯ store + ç»„ä»¶è¡Œä¸ºç¬¦åˆå¥‘çº¦
