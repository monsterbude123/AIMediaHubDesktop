---
layer: process
---

# Toast 通知 + 复制诊断交互

> **关联 Spec**: BDD S1（API 错误自动通知 + 复制诊断）、S3（网络不可达错误）、S4（超时错误）  
> **关联 Design**: §4.2 数据流 — 通知器 + 归一化  
> **组件**: `src/support/feedbackNotifier.ts` → `reportApiError()` → sonner `toast.error()` / `toast.warning()`

---

## 1. 线框图（4 状态 × 2 类型）

### A. toast.error — "请求失败"

#### 状态 1: 默认（弹出时）

```
┌──────────────────────────────────────────────────────────────┐
│                                                               │
│  ┌──────────────────────────────────────────────────────────┐│
│  │  ✕  请求失败                                             ││
│  │                                                          ││
│  │  GET /api/v1/assets                                      ││
│  │  状态码: 503  错误码: 100001                              ││
│  │  消息: Service Unavailable                               ││
│  │                                                          ││
│  │  ─────────────────────────────────────────────────────── ││
│  │                                                          ││
│  │  复制诊断                                                ││
│  │                                                          ││
│  └──────────────────────────────────────────────────────────┘│
│                                                               │
│  （sonner toast 右下角弹出，4.5s 后自动消失）                   │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

#### 状态 2: 用户点击"复制诊断"（交互中）

```
┌──────────────────────────────────────────────────────────┐
│  ✕  请求失败                                             │
│                                                          │
│  GET /api/v1/assets                                      │
│  状态码: 503  错误码: 100001                              │
│  消息: Service Unavailable                               │
│                                                          │
│  ─────────────────────────────────────────────────────── │
│                                                          │
│  ⏳ 正在复制...                                          │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

#### 状态 3: 复制成功

```
┌──────────────────────────────────────────────────────────┐
│  ✕  请求失败                                             │
│                                                          │
│  GET /api/v1/assets                                      │
│  状态码: 503  错误码: 100001                              │
│  消息: Service Unavailable                               │
│                                                          │
│  ─────────────────────────────────────────────────────── │
│                                                          │
│  ✓ 已复制到剪贴板                                        │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

#### 状态 4: 复制失败（降级）

```
┌──────────────────────────────────────────────────────────┐
│  ✕  请求失败                                             │
│                                                          │
│  GET /api/v1/assets                                      │
│  状态码: 503  错误码: 100001                              │
│  消息: Service Unavailable                               │
│                                                          │
│  ─────────────────────────────────────────────────────── │
│                                                          │
│  复制诊断                                                │
│                                                          │
│  ⚠ 复制失败，请手动复制                                  │
│  （同时浏览器控制台 console.warn 输出诊断包文本）          │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

---

### B. toast.warning — "操作未完成"（超时场景）

#### 状态 1: 默认（弹出时）

```
┌──────────────────────────────────────────────────────────┐
│  △  操作未完成                                           │
│                                                          │
│  GET /api/v1/assets/scan/status                           │
│  消息: 请求超时，请检查网络或稍后重试                       │
│                                                          │
│  ─────────────────────────────────────────────────────── │
│                                                          │
│  复制诊断                                                │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

> **注意**: warning 类型不显示"状态码"行（因为超时 status=0，无意义），且图标为 △（三角形警告）而非 ✕。

#### 状态 2/3/4: 复制诊断交互

与 toast.error 状态 2/3/4 一致（省略重复线框图）。

---

### C. toast.error — "网络不可达"（BDD S3）

#### 状态 1: 默认

```
┌──────────────────────────────────────────────────────────┐
│  ✕  请求失败                                             │
│                                                          │
│  GET /api/v1/health                                       │
│  消息: 无法连接后端服务，请确认后端已启动                   │
│                                                          │
│  ─────────────────────────────────────────────────────── │
│                                                          │
│  复制诊断                                                │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

> **差异**: 网络不可达错误 status=0，不显示"状态码"行，只显示 URL + 归一化消息。

---

## 2. 交互说明

| 元素 | 行为 | 触发条件 | 关联 Spec Scenario |
|------|------|----------|-------------------|
| **toast 弹出** | 右下角从底部滑入（sonner 默认动画），4.5s 后自动消失 | `reportApiError()` 调用 + 去重检查通过（recentShown 中相同 key 距今 ≥ 3000ms） | BDD S1, S2, S3, S4 |
| **toast 去重不弹出** | 事故写入 recentIncidents 但不弹 toast | 相同 `method:url:status` key 在 3000ms 内已弹过 | BDD S2 |
| **toast silent 模式** | 事故写入 recentIncidents 但不弹 toast + 不更新 recentShown | `reportApiError(error, { silent: true })` | BDD S9 |
| **"复制诊断" action** | ① `buildFeedbackBundle()` → ② `serializeBundleToText()` → ③ `navigator.clipboard.writeText()` → ④ toast 文字更新为"已复制到剪贴板" | 用户点击 toast 底部的"复制诊断"文字 | BDD S1 |
| **toast 自动消失** | sonner `duration: 4500`（4.5 秒），用户点击"复制诊断"时暂停计时（sonner 的 `action` 不会阻止 toast dismiss，但可通过 `onClick` 配合 `dismiss` 管理） | 弹出后计时到达 | sonner 默认行为 |
| **toast.error 弹出** | `normalizeApiError()` 判定 level="error" → `toast.error("请求失败", { description, action })` | status ≥ 500 或 网络不可达 | BDD S1, S3 |
| **toast.warning 弹出** | `normalizeApiError()` 判定 level="warning" → `toast.warning("操作未完成", { description, action })` | 超时（status=0 + requestId="timeout"）或 status 4xx | BDD S4 |
| **去重 Map GC** | 异步清理 `recentShown` 中距今 > 5000ms 的条目；Map 超过 50 条时删除最旧条目 | 每次弹出 toast 后触发 | Invariant I2 |

---

## 3. 样式说明

| 属性 | toast.error | toast.warning |
|------|-------------|---------------|
| **位置** | 右下角（sonner 默认 `position="bottom-right"`） | 同 |
| **图标** | `✕`（sonner error 默认图标）或 `XCircle` (lucide) | `△`（sonner warning 默认图标）或 `AlertTriangle` (lucide) |
| **标题** | "请求失败" | "操作未完成" |
| **标题颜色** | `text-red-400`（sonner error 默认） | `text-amber-400`（sonner warning 默认） |
| **内容区** | HTTP 方法 + URL + 状态码 + 错误码 + 消息（`text-sm text-muted-foreground`） | URL + 归一化消息 |
| **分割线** | `border-t border-border` | 同 |
| **"复制诊断" action** | `text-sm text-blue-400 cursor-pointer hover:text-blue-300` | 同 |
| **z-index** | sonner 默认 `z-50`（toast 层级） | 同 |
| **宽度** | `min-w-[356px] max-w-[420px]`（sonner 默认） | 同 |
| **动画** | sonner 默认 slide-in-from-bottom + fade | 同 |
| **响应式** | 移动端 `bottom: 0, left: 0, right: 0`（sonner 的 `mobileOffset`） | 同 |

### sonner <Toaster /> 全局配置（main.tsx）

```tsx
<Toaster
  position="bottom-right"
  toastOptions={{
    duration: 4500,
    classNames: {
      toast: 'bg-card border border-border text-foreground',
      title: 'text-sm font-semibold',
      description: 'text-xs text-muted-foreground',
    },
  }}
/>
```

---

## 4. 状态变化表

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|----------|-----------|----------|
| **toast.error 默认** | `reportApiError()` + 去重通过 + level="error" | 显示 ✕ 图标 + "请求失败" + URL/状态码/消息 + "复制诊断" | `FeedbackIncident`（method/url/status/code/message） |
| **toast.warning 默认** | `reportApiError()` + 去重通过 + level="warning" | 显示 △ 图标 + "操作未完成" + URL/归一化消息 + "复制诊断"（无状态码行） | `FeedbackIncident`（method/url/message） |
| **复制中** | 用户点击"复制诊断" | "复制诊断"文字 → "⏳ 正在复制..." | `FeedbackBundle`（从 recentIncidents 构建） |
| **复制成功** | `clipboard.writeText()` resolve | "正在复制..." → "✓ 已复制到剪贴板"（toast 保持显示，不自动消失） | 无额外数据 |
| **复制失败** | `clipboard.writeText()` reject | 恢复"复制诊断" + toast 下方出现"⚠ 复制失败，请手动复制"提示 + console.warn 输出诊断包文本 | 无额外数据 |
| **去重跳过** | 相同 key 在 3000ms 内已弹过 | 无 toast（但事故已写入 recentIncidents） | `recentShown: Map<string, number>` |
| **silent 跳过** | `options.silent === true` | 无 toast（但事故已写入 recentIncidents） | 无额外数据 |

---

## 5. 移交清单（交 ui-ux-pro-max）

| # | 设计决策 | 当前取值（待确认） | 备注 |
|---|---------|-------------------|------|
| 1 | toast 持续时间 | 4500ms | 对于含"复制诊断"的 toast，是否应更长？ |
| 2 | "复制诊断"文字颜色 | `text-blue-400` | 是否用项目 accent（green-500）？ |
| 3 | 复制成功后 toast 行为 | 保持显示（不自动 dismiss） | 还是 toast 消失 + 新 toast "已复制"？ |
| 4 | 复制失败降级方案 | toast 内提示 + console.warn | 是否还需要其他降级路径？ |
| 5 | toast 最大宽度 | `max-w-[420px]` | 诊断信息较长时是否需要更宽？ |
| 6 | 动效 | sonner 默认 slide-in-from-bottom + fade | 移交 ui-ux-pro-max 确认是否保持 |
| 7 | toast 内分割线样式 | `border-t border-border` | — |
| 8 | toast 背景色 | `bg-card border border-border` | 与项目深色主题一致（主题令牌） |
| 9 | error 图标 | sonner 默认 `✕` | 是否替换为 lucide `XCircle`？ |
| 10 | warning 图标 | sonner 默认 `△` | 是否替换为 lucide `AlertTriangle`？ |
