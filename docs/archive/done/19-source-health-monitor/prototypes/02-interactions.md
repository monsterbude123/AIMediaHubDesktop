# 02-interactions.md — 交互说明

> **目的**：详细描述 source 健康度监控的交互行为（hover / click / drag / state transition）
> **关联 spec**: [../spec.md §6](../spec.md#6-组件契约)
> **设计标准**: [../../../standards/module-integration.md §7.5](../../../standards/module-integration.md)（触摸支持）

---

## 1. LogFilterBar 圆点交互

### 1.1 Hover Tooltip

**触发**：鼠标 hover 圆点（无 hover 圆点时，hover 整个 source 按钮）

**Tooltip 显示时机**：hover 200ms 后弹出，鼠标移开 100ms 后消失

**Tooltip 内容（按状态）**：

| 状态 | Tooltip 文本 | 颜色 | 图标 |
|------|-------------|------|------|
| `healthy` | `AXUM 最后消息: 2秒前` | 绿 #2ecc71 | ✓ |
| `idle` | `AXUM 已沉寂 35s（最后消息: 2026-07-11 12:00:25）` | 灰 #95a5a6 | ⏱ |
| `unhealthy` | `SCANNER 启动失败: connection refused` | 红 #e74c3c | ✗ |

**Tooltip 位置**：

```
  ┌─LogFilterBar────────────────────────────────────────────┐
  │  ┌──────────┐                                            │
  │  │ AXUM   ● │  ← 鼠标 hover                               │
  │  └──────────┘                                            │
  │        ╔════════════════════════════════════╗            │
  │        ║ AXUM 最后消息: 2秒前                ║            │
  │        ║ 检测时间: 2026-07-11 12:00:35      ║            │
  │        ╚════════════════════════════════════╝            │
  │      ↑ tooltip 在按钮下方 8px, 居中对齐                   │
  └──────────────────────────────────────────────────────────┘
```

**Tooltip 视觉**：

- 背景：`bg-popover`（亮色 #ffffff / 暗色 #2a2a2a）
- 边框：1px solid `border` (#e0e0e0 / #3a3a3a)
- 圆角：6px
- 内边距：8px 12px
- 字号：12px
- 阴影：`shadow-md`
- 最大宽度：300px（避免长 tooltip 撑破布局）

### 1.2 Click 行为

**决策（OQ6 决议）**：圆点 click **不弹 popover**，仅 hover tooltip。

**理由**：

- 降低 UX 复杂度（用户更习惯用 hover 看详情）
- 避免与 source 按钮 click（toggle 过滤维度）冲突
- 点击 source 按钮本身已能过滤 logs，可视为「深入查看」

**未来扩展（Out of Scope）**：v2 可考虑加 popover 详细面板

### 1.3 Source 按钮 Click（既有行为，保持不变）

| 状态 | 行为 |
|------|------|
| 单击 | toggle 该 source 的过滤激活态（active ↔ inactive） |
| 双击 | 全选 / 全不选（既有行为） |
| 长按 | 显示「只显示此 source」快捷菜单（既有行为） |

> 圆点叠加在按钮上不影响 click 区域（pointer-events: none 透传）

---

## 2. SourceHealthBanner 交互

### 2.1 显示 / 隐藏

**显示条件**：`healthMap` 中存在 ≥ 1 个 `idle` 或 `unhealthy` 状态的 source

**隐藏条件**：所有 source 都为 `healthy`

**动画**：

- 出现：200ms ease-out 淡入 + 4px slide-down
- 消失：200ms ease-in 淡出 + 4px slide-up

### 2.2 折叠 / 展开

**折叠触发**：异常 source 数量 > 3

**折叠态显示**：

```
  ┌─SourceHealthBanner (折叠)────────────────────────────────────┐
  │  ⚠ 5 个 source 异常                              [展开 ▼]   │
  └──────────────────────────────────────────────────────────────┘
```

**展开后**：

```
  ┌─SourceHealthBanner (展开)────────────────────────────────────┐
  │  ⚠ 5 个 source 异常                              [收起 ▲]   │
  │                                                               │
  │  ┌─AXUM─────────────────────────────────────────────────────┐│
  │  │ 沉寂 35s   最后消息: 2026-07-11 12:00:25                 ││
  │  └──────────────────────────────────────────────────────────┘│
  │  ┌─SCANNER──────────────────────────────────────────────────┐│
  │  │ 启动失败: connection refused                             ││
  │  └──────────────────────────────────────────────────────────┘│
  │  ...                                                          │
  └──────────────────────────────────────────────────────────────┘
```

**展开 / 收起动画**：

- max-height 过渡：200ms ease-out
- 展开后自动滚动到 banner（让用户看到内容）

### 2.3 单条 source 操作

每条 source 行（含操作按钮）：

| 按钮 | 行为 |
|------|------|
| `查看相关日志` | 切换 LogStream 过滤维度到该 source + 滚动到顶部 |
| `静音 5 分钟` | 5 分钟内不显示该 source 的 SourceHealthBanner 条目（不影响 diagnostic 日志） |
| `重试联通`（仅 unhealthy） | 手动调用 `GET /api/diagnostics/connectivity?force=true`，更新 healthMap |

### 2.4 Hover Tooltip（每行 source）

```
  ┌─AXUM─────────────────────────────────────────────┐
  │ 沉寂 35s                                         │
  │ 最后消息: 2026-07-11 12:00:25                     │
  │ 阈值: 30000ms（可在设置中调整）                    │
  │ 已 emit 诊断条目: 1 次（最近: 12:01:00）           │
  └──────────────────────────────────────────────────┘
```

---

## 3. SystemSettingsPage 滑块交互

### 3.1 拖动滑块

**触发**：鼠标 / 触摸拖动 slider 滑块

**实时反馈**：

- 滑块上方显示当前值（气泡 tooltip）
- LogFilterBar 圆点状态**实时**重新计算（不需 reload）
- 状态变化在 100ms 内完成（spec Invariant 2）

**松手后**：

- 值持久化到 localStorage（Zustand persist 自动）
- 不发任何网络请求（纯本地配置）

**键盘操作**：

- Tab 聚焦
- ← / → 步进
- Home / End 跳到 min / max
- PageUp / PageDown 步进 ×10

### 3.2 滑块与 store 联动（详细时序）

```
[用户拖动滑块]
    ↓
[Slider onChange 事件]
    ↓
[调用 setConfig('diagnostic.sourceHealthThresholdMs', 5000)]
    ↓
[useAppConfigStore 更新 state]
    ↓
[所有 useSourceHealth 实例通过 useStore selector 收到新值]
    ↓
[下一次 timer tick (≤5s) 重新计算 healthMap]
    ↓
[LogFilterBar 圆点 className 更新]
    ↓
[浏览器重绘（< 16ms）]
    ↓
[用户看到圆点变化]
```

### 3.3 重置默认值

- 滑块右侧 `重置` 按钮
- 点击 → 弹确认 dialog「重置为默认 30000ms?」
- 确认 → store 恢复 defaultValue

---

## 4. 跨组件联动

### 4.1 状态变化传播链

```
[useLogStream 收到新 entry]
    ↓
[update lastSeenBySource]
    ↓
[useSourceHealth 计算 healthMap]
    ↓
[LogFilterBar 圆点 className 变化]
    ↓
[SourceHealthBanner 列表减少（如有 source 恢复）]
```

### 4.2 状态变化检测点

| 检测点 | 触发 | 频率 |
|--------|------|------|
| 启动联通 | 应用启动 1s | 1 次 |
| 新 entry 到达 | useLogStream emit | 实时 |
| 周期 timer | setInterval | 5s（可配置） |
| 配置变更 | 滑块拖动 | 用户操作 |
| Banner 操作 | 静音 / 重试 | 用户操作 |

### 4.3 SSE 断开 / 重连时的处理

| SSE 状态 | useSourceHealth 行为 |
|----------|---------------------|
| 连接中 | timer 正常扫描 |
| 断开 | timer 暂停，healthMap 保留上次状态（避免误判为沉寂） |
| 重连中 | timer 恢复扫描，lastSeen 立即重置为 now |
| 重连成功 | lastSeen 持续更新 |

---

## 5. 键盘快捷键

| 快捷键 | 行为 | 适用范围 |
|--------|------|----------|
| `Ctrl+,` | 打开 SystemSettingsPage | 全局 |
| `Ctrl+Shift+H` | 打开 / 关闭 SourceHealthBanner 展开态 | BottomPanel Logs Tab |
| `Esc` | 关闭 tooltip / 折叠 banner | 焦点在 banner 时 |
| `Tab` | 在 banner 各按钮间切换 | 焦点在 banner 时 |

---

## 6. 触摸交互（仅 sm/xs）

### 6.1 圆点（无 hover 概念）

- 触摸圆点 → 弹出 tooltip（同 hover 文案）
- 触摸圆点外 → tooltip 消失
- 触摸 source 按钮 → toggle 过滤（既有行为）

### 6.2 Banner 折叠

- 单击 banner 标题 → 切换折叠 / 展开
- 长按 banner 标题 → 弹操作菜单（静音全部 / 刷新全部）

### 6.3 滑块

- 触摸拖动滑块手柄
- 手柄放大到 24×24px（避免误触）
- 拖动时显示气泡 tooltip（当前值）

---

## 7. 可访问性交互

| 元素 | 键盘 | ARIA |
|------|------|------|
| 圆点 | Tab 聚焦 | `aria-label="AXUM 状态：健康 / 沉寂 35s / 启动失败"` |
| Source 按钮 | Tab / Space / Enter | `aria-pressed` (toggle 状态) |
| Banner 折叠按钮 | Tab / Space / Enter | `aria-expanded` |
| 滑块 | Tab / ←→ / Home/End | `aria-valuemin/max/now` |
| Tooltip | — | `role="tooltip"` |

---

## 8. 异常交互降级

| 场景 | 降级行为 |
|------|----------|
| 联通 API 请求失败 | 所有 source 显示 ⚫ 灰点（保守降级），不显示红点 |
| 联通 API 超时（> 2s） | 同上 + 1s 后自动重试 1 次 |
| 联通 API 500 | 同上 + SourceHealthBanner 显示「联通检测失败，请稍后查看」 |
| localStorage 不可用 | 滑块值不持久化（仅运行时有效），不报错 |
| SSE 完全断开 | banner 显示「日志流断开，部分状态可能不准确」（额外提示） |

---

## 9. 关联 spec 章节

- [spec.md §3 Invariant 3（反馈幂等性）](../spec.md#3-invariants永真性质-3-条)
- [spec.md §6.1 LogFilterBar 改动](../spec.md#61-logfilterbar-改动向后兼容)
- [spec.md §6.2 useSourceHealth hook](../spec.md#62-usesourcehealth-hook新增)
- [spec.md §6.3 SourceHealthBanner](../spec.md#63-sourcehealthbanner新增)
- [spec.md §7.4 可访问性（a11y）](../spec.md#74-可访问性a11y)
