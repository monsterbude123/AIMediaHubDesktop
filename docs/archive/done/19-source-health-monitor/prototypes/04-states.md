# 04-states.md — 状态变化

> **目的**：枚举 source 健康度所有状态、转换路径、边界条件
> **关联 spec**: [../spec.md §3 Invariants](../spec.md#3-invariants永真性质-3-条) / [../spec.md §4 E2E](../spec.md#4-e2e-场景-4-个)

---

## 1. Source 健康度状态机

### 1.1 状态枚举

| 状态 | 含义 | 圆点 | 视觉 |
|------|------|------|------|
| `healthy` | 启动成功 + 当前活跃（lastSeenMs < thresholdMs） | 🟢 绿 | 实心圆 ● |
| `idle` | 启动成功 + 当前沉寂（lastSeenMs ≥ thresholdMs） | ⚫ 灰 | 空心圆 ○ + 斜纹 |
| `unhealthy` | 启动失败 | 🔴 红 | 实心圆 + ✗ |

### 1.2 状态转换图

```
                          ┌────────────────┐
                          │   healthy      │
                          │   (启动成功)    │
                          └────────┬───────┘
                                   │
                  ┌────────────────┼────────────────┐
                  │                │                │
        (新消息到达,         (lastSeenMs ≥         (启动联通
         lastSeen 重置)       thresholdMs)          返回 unhealthy)
                  │                │                │
                  ↓                ↓                ↓
          ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
          │   healthy    │  │   idle       │  │ unhealthy    │
          │  (持续活跃)  │  │   (沉寂)     │  │ (启动失败)    │
          └──────────────┘  └──────┬───────┘  └──────┬───────┘
                                   │                │
                                   │  (新消息到达,   │  (手动 retry
                                   │   lastSeen 重置)│   或下次启动
                                   │                │   联通 healthy)
                                   ↓                ↓
                            ┌──────────────┐  ┌──────────────┐
                            │   healthy    │  │   healthy    │
                            └──────────────┘  └──────────────┘
```

### 1.3 状态转换表

| From | To | 触发条件 | 副作用 |
|------|----|--------- |--------|
| `healthy` | `healthy` | 新消息到达 | 更新 lastSeenMs |
| `healthy` | `idle` | timer 扫描：`now - lastSeenMs >= thresholdMs` | emit 诊断日志（首次） + banner 显示 |
| `healthy` | `unhealthy` | 启动联通返回 `unhealthy` | banner 显示「启动失败」 |
| `idle` | `healthy` | 新消息到达 | 更新 lastSeenMs + banner 移除该条目 |
| `idle` | `idle` | timer 扫描：仍超阈值 | 不 emit（幂等窗口内） |
| `unhealthy` | `healthy` | 手动 retry / 下次启动联通返回 `healthy` | banner 移除该条目 |
| `unhealthy` | `unhealthy` | 持续 unhealthy | 不 emit（启动失败只 emit 1 次） |

### 1.4 状态机不变量（对应 spec Invariant 1）

- ✅ 状态 ∈ `{healthy, idle, unhealthy}`，无第四态
- ✅ `healthy → idle` 仅当 `lastSeenMs > thresholdMs`
- ✅ `healthy → unhealthy` 仅当 启动联通返回 `unhealthy`
- ✅ `idle → healthy` 仅当 新消息到达
- ✅ `unhealthy → healthy` 仅当 下次联通返回 `healthy`

---

## 2. 启动联通检测状态

### 2.1 状态枚举

| 状态 | 含义 | UI 表现 |
|------|------|---------|
| `idle` | 尚未发起请求 | 所有圆点显示 ⚫ 灰（保守初始态） |
| `loading` | 请求中（< 200ms） | 圆点带 loading spinner |
| `success` | 全部 healthy | 按结果渲染（9 绿 + 1 红等） |
| `partial_failure` | 部分 healthy + 部分 unhealthy | 按结果渲染 |
| `total_failure` | 全部 unhealthy | 10 个红点 + banner 强提示 |
| `request_error` | HTTP 错误 / 超时 | 圆点全部变 ⚫ 灰（保守降级） + banner「联通失败」 |

### 2.2 时序图

```
[t=0s]    应用启动
[t=0.5s]  LogFilterBar 渲染
[t=0.5s]  所有圆点 ⚫ 灰（idle 态）
[t=1s]    useSourceHealth 调用 getConnectivity()
[t=1s]    loading 态：圆点带 spinner
[t=1.2s]  收到响应（success / partial / total）
[t=1.2s]  按结果更新 healthMap
[t=1.2s]  圆点切换为对应颜色
[t=1.2s]  banner 根据 unhealthy 数量决定显示
```

### 2.3 异常处理

| 异常 | 降级行为 |
|------|----------|
| HTTP 404 | request_error：全部灰 |
| HTTP 500 | request_error：全部灰 + banner 提示「联通检测失败」 |
| 超时（> 2s） | request_error：全部灰 + 自动重试 1 次 |
| JSON parse 失败 | request_error：全部灰 + console.error |
| 网络断开 | request_error：全部灰 + 等待 SSE 重连后重试 |

---

## 3. SourceHealthBanner 显示状态

### 3.1 状态枚举

| 状态 | 含义 | UI 表现 |
|------|------|---------|
| `empty` | 所有 source healthy | 不显示（`display: none`） |
| `single` | 1 个异常 source | 显示单行（如「AXUM 已沉寂 35s」） |
| `multi_collapsed` | 2-3 个异常 source | 显示「N 个 source 异常」+ 展开按钮 |
| `multi_expanded` | ≥ 2 个异常 source 且展开 | 显示详细列表 |
| `multi_overflow` | > 3 个异常 source | 强制折叠态 + 展开按钮 |
| `mixed` | 含 idle + unhealthy | 分组显示（idle 在前，unhealthy 在后） |

### 3.2 状态转换图

```
       ┌───────────────────────────────────────────┐
       │              empty                        │◀──── (所有 source healthy)
       │         (不显示)                          │
       └────────────────┬──────────────────────────┘
                        │ (任一 source 非 healthy)
                        ↓
       ┌───────────────────────────────────────────┐
       │             single                        │◀──── (恰好 1 个异常)
       │   "AXUM 已沉寂 35s"                       │
       └────────────────┬──────────────────────────┘
                        │ (第 2 个 source 异常)
                        ↓
       ┌───────────────────────────────────────────┐
       │       multi_collapsed                     │◀──── (2-3 个异常，折叠)
       │   "⚠ N 个 source 异常  [展开 ▼]"           │
       └────────────────┬──────────────────────────┘
                        │ (用户点击展开)
                        ↓
       ┌───────────────────────────────────────────┐
       │        multi_expanded                     │◀──── (用户展开)
       │   ┌─AXUM────────────────────────────────┐  │
       │   │ ...                                │  │
       │   ├─SCANNER────────────────────────────┤  │
       │   │ ...                                │  │
       │   └────────────────────────────────────┘  │
       └────────────────┬──────────────────────────┘
                        │ (异常数 > 3)
                        ↓
       ┌───────────────────────────────────────────┐
       │        multi_overflow                     │◀──── (> 3 个，强制折叠)
       │   "⚠ 5 个 source 异常  [展开 ▼]"           │
       └───────────────────────────────────────────┘
```

### 3.3 Banner 状态转换条件

| From | To | 触发条件 |
|------|----|---------|
| `empty` | `single` | 1 个 source 变为 idle / unhealthy |
| `single` | `empty` | 唯一的 1 个 source 恢复 healthy |
| `single` | `multi_collapsed` | 第 2 个 source 异常 |
| `multi_collapsed` | `single` | 多余的 source 恢复，只剩 1 个 |
| `multi_collapsed` | `multi_overflow` | 异常 source 数 > 3 |
| `multi_collapsed` | `empty` | 全部 source 恢复 |
| `multi_expanded` | `multi_collapsed` | 用户点击折叠 |
| `multi_overflow` | `multi_collapsed` | 异常 source 数 ≤ 3 |

---

## 4. 周期 Timer 状态

### 4.1 状态枚举

| 状态 | 含义 | 副作用 |
|------|------|--------|
| `stopped` | 未启动 | 无 |
| `running` | 正常运行 | 周期扫描 healthMap |
| `paused_sse_disconnected` | SSE 断开，timer 暂停 | 保留 lastSeenMs（避免误判） |
| `paused_page_hidden` | 页面隐藏（visibilitychange） | 暂停扫描（节省 CPU） |
| `cleared` | 已清理（unmount） | clearInterval 调用 |

### 4.2 状态转换

```
[组件 mount]
    ↓
[stopped]
    ↓
[start timer]
    ↓
[running] ───────┐
    │            │
    │ (SSE 断开) │ (SSE 重连)
    ↓            │
[paused_sse_    │
 disconnected] ─┘

[running] ───────┐
    │            │
    │ (page 隐藏)│ (page 可见)
    ↓            │
[paused_page_   │
 hidden] ────────┘

[running] / [paused_*]
    ↓
[组件 unmount]
    ↓
[cleared]
```

### 4.3 Timer 配置

| 配置 | 默认值 | 范围 | 来源 |
|------|--------|------|------|
| `checkIntervalMs` | 5000 | 1000-30000 | `useAppConfigStore` |
| `thresholdMs` | 30000 | 5000-300000 | `useAppConfigStore` |
| `cooldownMs` | 60000 | 10000-600000 | `useAppConfigStore` |

---

## 5. 反馈幂等性状态（对应 spec Invariant 3）

### 5.1 Emit 防抖状态机

每个 source 维护 `lastEmitAtMs: number`：

```
[source 进入 idle 状态]
    ↓
[检查 lastEmitAtMs]
    ↓
[now - lastEmitAtMs >= cooldownMs?]
    ├─ 是 → emit 诊断日志 + 更新 lastEmitAtMs
    └─ 否 → 跳过（不 emit）
```

### 5.2 Banner 显示幂等

每个 source 在 banner 中只显示一条（同状态去重）：

```
[source X 已在 banner 中显示 (idle)]
    ↓
[source X 仍为 idle]
    ↓
[banner 不变（去重）]
    ↓
[source X 变为 healthy → idle（新事件）]
    ↓
[banner 更新（重新 emit）]
```

---

## 6. 边界条件

### 6.1 时间边界

| 边界 | 行为 |
|------|------|
| `lastSeenMs = 0`（从未活跃） | 视为 unhealthy？不——视为「刚启动未检测」→ healthy（启动联通通过）|
| `now - lastSeenMs === thresholdMs` | 视为 idle（边界值归入 idle） |
| `thresholdMs = 5000`（最小值） | 5s 无新消息即 idle |
| `thresholdMs = 300000`（最大值） | 5min 无新消息才 idle |

### 6.2 Source 数量边界

| 边界 | 行为 |
|------|------|
| 0 个 source | 不可能（10 source 是硬编码） |
| 1 个 source | LogFilterBar 仅 1 个按钮 |
| 10 个 source（标准） | 全部按规则渲染 |
| > 10 个 source | 不可能（本 change 固定 10 个） |

### 6.3 Network 边界

| 边界 | 行为 |
|------|------|
| 完全离线 | 联通 API 超时 → request_error → 全部灰 |
| 间歇性网络 | 重试 1 次后放弃 |
| 联通 API 慢（> 2s） | 视为超时 → request_error |

### 6.4 用户操作边界

| 操作 | 行为 |
|------|------|
| 静音某 source 5 分钟 | 5 分钟内该 source 不显示在 banner（不影响诊断日志） |
| 静音到期 | 重新显示该 source（如仍异常） |
| 重试联通 | 立即发起请求 + 更新 healthMap |
| 调整阈值 | 立即重算（< 100ms）所有 source 状态 |

---

## 7. 错误处理决策表

| 错误场景 | 检测点 | 降级行为 | 恢复条件 |
|----------|--------|----------|----------|
| 联通 API 5xx | getConnectivity catch | 全部圆点灰 + banner 提示 | 下次联通成功 |
| 联通 API 超时 | getConnectivity AbortController | 同上 | 下次联通成功 |
| 联通 API 4xx | getConnectivity catch | console.error + 全部灰 | 下次联通成功 |
| JSON parse 失败 | getConnectivity then | console.error + 全部灰 | 下次联通成功 |
| SSE 断开 | useLogStream status | timer 暂停 + lastSeenMs 保留 | SSE 重连 |
| localStorage 写入失败 | Zustand persist | 配置仅运行时有效 | 下次正常写入 |
| emit 失败 | emit_diagnostic_issue | console.error + 不阻塞主流程 | 下次 emit |

---

## 8. 状态测试矩阵

每个状态至少 1 个 E2E / 单元测试：

| 状态 | 测试类型 | 测试名 |
|------|---------|--------|
| 启动 success | E2E | E2E-1 |
| 启动 partial_failure | E2E | (mock 后端) |
| 启动 total_failure | 单元 | useSourceHealth.test.ts |
| 启动 request_error | 单元 | useSourceHealth.test.ts |
| healthy → idle | E2E | E2E-2 |
| idle → healthy | E2E | E2E-2 step 9 |
| healthy → unhealthy | 单元 | useSourceHealth.test.ts |
| unhealthy → healthy | 单元 | (手动 retry 路径) |
| Banner empty | 单元 | SourceHealthBanner.test.tsx |
| Banner single | 单元 | SourceHealthBanner.test.tsx |
| Banner multi_collapsed | 单元 | SourceHealthBanner.test.tsx |
| Banner multi_expanded | 单元 | SourceHealthBanner.test.tsx |
| Banner multi_overflow | 单元 | SourceHealthBanner.test.tsx |
| Timer 暂停 SSE | 单元 | useSourceHealth.test.ts |
| Timer 暂停 page hidden | 单元 | useSourceHealth.test.ts |
| Emit 幂等 | 单元 | useSourceHealth.test.ts |
| 阈值变更联动 | E2E | E2E-3 |
| 18-diagnostic 双路由 | E2E | E2E-4 |

---

## 9. 关联 spec 章节

- [spec.md §2 BDD 场景](../spec.md#2-bdd-场景5-个覆盖启动运行配置迁移反向语义)
- [spec.md §3 Invariants](../spec.md#3-invariants永真性质-3-条)
- [spec.md §4 E2E 场景](../spec.md#4-e2e-场景-4-个)
- [spec.md §6.2 useSourceHealth hook](../spec.md#62-usesourcehealth-hook新增)
- [spec.md §7.2 兼容性](../spec.md#72-兼容性)
