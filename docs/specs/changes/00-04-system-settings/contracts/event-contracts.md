---
layer: fact
---

# 00-04-system-settings — Event Contracts

> **状态**: 🟢 approved
> **生效日期**: 2026-07-24
> **所属层**: 基座层（Foundation）
> **覆盖能力**: 跨标签页同步（define.md §Capabilities #5）

---

## §1 事件架构

```
┌─────────────────────────────────────────────────────────────┐
│                    system_settings 表（后端 SQLite）          │
│                                                             │
│  PUT /api/v1/config/{key}                                   │
│    ├── 写入 system_settings                                 │
│    └── 返回 200                                             │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────────────┐
│                 Browser Tab A（发起修改）                       │
│                                                              │
│  useAppConfigStore.setSetting(key, value)                    │
│    ├── PUT /api/v1/config/{key}                              │
│    ├── react-query invalidation → 局部 re-render             │
│    └── localStorage.setItem('settings:broadcast', {...})     │  ← 写入信号
└──────────────────────┬───────────────────────────────────────┘
                       │
          window.dispatchEvent(new StorageEvent('storage', {
            key: 'settings:broadcast',
            newValue: JSON.stringify({ key, value, timestamp })
          }))
                       │
                       ▼
┌──────────────────────────────────────────────────────────────┐
│                 Browser Tab B（接收同步）                       │
│                                                              │
│  window.addEventListener('storage', handler)                 │
│    ├── 4 边界处理                                             │
│    │   ├── 正常: key === 'settings:broadcast' → parse detail │
│    │   ├── null: 忽略（清除信号，非同步触发）                    │
│    │   ├── 非法 JSON: 静默忽略 + console.warn                 │
│    │   └── key 不匹配: 忽略（非 settings 域）                  │
│    ├── react-query refetch({ key: changedKey })              │
│    └── 500ms 内 UI 反映新值                                   │
└──────────────────────────────────────────────────────────────┘
```

---

## §2 `storage` Event（W3C 标准）

### 2.1 信号格式

| 属性 | 值 |
|------|-----|
| `event.type` | `"storage"` |
| `event.key` | `"settings:broadcast"` |
| `event.newValue` | JSON 字符串 |
| `event.oldValue` | 上一个值（通常为 null） |
| `event.storageArea` | `localStorage` |
| `event.url` | 触发标签页的 URL |

### 2.2 `newValue` Payload

```typescript
interface SettingsBroadcastPayload {
  /** 被修改的配置键（点分路径） */
  changedKey: string;

  /** 修改后的值（JSON 字符串） */
  newValue: string;

  /** 操作类型 */
  operation: 'set' | 'delete';

  /** 触发时间戳（ISO 8601 毫秒精度） */
  timestamp: string;
}
```

**示例**:
```json
{
  "changedKey": "agent.default_model",
  "newValue": "\"gpt-4o\"",
  "operation": "set",
  "timestamp": "2026-07-24T08:01:00.123Z"
}
```

---

## §3 `settings:changed` CustomEvent

### 3.1 事件定义

本模块**不在** Window 上额外定义 CustomEvent（`settings:changed` 不适用），原因：

1. **`storage` 事件天然覆盖**：W3C `storage` event 已满足跨标签页同步需求。
2. **单标签页不需要事件**：react-query cache invalidation 已处理同标签页内 re-render。
3. **避免事件冗余**：同时维护 `storage` 和 `settings:changed` 会导致 double-fire 风险。

### 3.2 替代：react-query 缓存策略

```
setSetting(key, value)
  ├── onMutate: 乐观更新 Zustand store
  ├── mutationFn: PUT /api/v1/config/{key}
  ├── onSuccess: invalidateQueries(['config', key])
  │   └── 同标签页内依赖该 key 的组件自动 re-render
  └── onSettled: localStorage.setItem('settings:broadcast', ...)
      └── 触发跨标签页同步
```

---

## §4 跨标签页同步处理器（伪代码规范）

```typescript
// ponytail: 监听 storage event 实现跨标签页同步
// 来源: spec.md REQ-4 Scenario: 跨标签页同步
// | 添加日期: 2026-07-24

interface StorageHandler {
  setup(): void;
  cleanup(): void;
}

function createSettingsSyncHandler(
  onConfigChanged: (changedKey: string) => void
): StorageHandler {
  const handler = (event: StorageEvent) => {
    // 边界 1: 非 settings 域 → 忽略
    if (event.key !== 'settings:broadcast') return;

    // 边界 2: null → 忽略（localStorage.removeItem 信号）
    if (event.newValue === null) return;

    // 边界 3: 非法 JSON → 静默忽略
    let payload: SettingsBroadcastPayload;
    try {
      payload = JSON.parse(event.newValue);
    } catch {
      console.warn('[settings:sync] invalid JSON in storage event, ignored');
      return;
    }

    // 边界 4: payload 结构校验
    if (!payload.changedKey || !payload.timestamp) {
      console.warn('[settings:sync] incomplete payload, ignored');
      return;
    }

    // 合法信号 → 触发 react-query refetch
    onConfigChanged(payload.changedKey);
  };

  return {
    setup: () => window.addEventListener('storage', handler),
    cleanup: () => window.removeEventListener('storage', handler),
  };
}
```

---

## §5 边界场景处理矩阵

| 场景 | `event.key` | `event.newValue` | 处理 |
|------|------------|------------------|------|
| 正常修改 | `"settings:broadcast"` | 合法 JSON | react-query refetch + UI 更新 |
| localStorage 清理 | `null` | `null` | 忽略（非同步信号） |
| 非法 JSON | `"settings:broadcast"` | `"{invalid"` | `console.warn` + 忽略 |
| 非 settings 域 | `"other-key"` | 任意 | 忽略 |
| payload 字段缺失 | `"settings:broadcast"` | `"{}"` | `console.warn` + 忽略 |
| 同一标签页触发 | N/A（同标签页不触发 storage） | N/A | react-query invalidation 已处理 |

---

## §6 与现有事件体系的集成

| 现有事件 | 是否关联 | 关系 |
|---------|---------|------|
| `scan:*` | ❌ 不关联 | |
| `logs:*` | ❌ 不关联 | |
| `model.*` | ❌ 不关联 | |
| `task.*` | ❌ 不关联 | |
| `workbench:*` | ❌ 不关联 | |
| `plugin:*` | ❌ 不关联 | |

> `system_settings` 的 `storage` event 是**独立通道**，不与现有 SSE/CustomEvent 体系交叉。
> Agent 编排层通过轮询 `/api/v1/config/agent.*` 读取 LLM 默认值，不依赖前端事件推送。
