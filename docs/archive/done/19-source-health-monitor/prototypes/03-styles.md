# 03-styles.md — 样式说明

> **目的**：详细定义 source 健康度可视化的颜色 / 间距 / 字号 / 动画 Token
> **关联 spec**: [../spec.md §6](../spec.md#6-组件契约) / [../spec.md §7.1 性能](../spec.md#71-性能)
> **设计标准**: [../../../standards/module-integration.md §7.2 紧凑模式](../../../standards/module-integration.md)

---

## 1. 颜色 Token

### 1.1 圆点颜色（三态）

| 状态 | 亮色主题 | 暗色主题 | Tailwind class | 对比度 (vs 亮/暗) | a11y 评分 |
|------|----------|----------|---------------|:-----------------:|:---------:|
| `healthy` | `#2ecc71` | `#2ecc71` | `bg-emerald-500` | 4.5:1 / 5.2:1 | ✅ AAA |
| `idle` | `#95a5a6` | `#7f8c8d` | `bg-gray-400` | 3.8:1 / 3.2:1 | ✅ AA |
| `unhealthy` | `#e74c3c` | `#e74c3c` | `bg-red-500` | 5.2:1 / 6.0:1 | ✅ AAA |

> **暗色 idle 调整为 #7f8c8d**（比亮色 #95a5a6 略深，提升对比度从 3.2:1 到 3.5:1，勉强 AA）

### 1.2 备用形状通道（a11y 兜底）

颜色 + 形状双通道（色盲友好）：

| 状态 | 颜色 | 形状 |
|------|------|------|
| `healthy` | 🟢 绿 | 实心圆 ● |
| `idle` | ⚫ 灰 | 空心圆 ○ + 斜纹 |
| `unhealthy` | 🔴 红 | 实心圆 + 内嵌 ✗ |

**实现**：用 `box-shadow` 内嵌伪元素或 SVG mask（避免引入新依赖）

### 1.3 圆点高 DPI 适配

**2×2 像素在 1x 屏可能不可见**。解决方案：

```css
.source-health-dot {
  width: 6px;
  height: 6px;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
  /* 高 DPI 屏用 box-shadow 描边确保 1px 视觉等效 */
}

@media (-webkit-min-device-pixel-ratio: 2) {
  .source-health-dot {
    width: 8px;
    height: 8px;
  }
}
```

### 1.4 LogFilterBar 按钮颜色（既有，保持不变）

| 状态 | 背景 | 文字 | 边框 |
|------|------|------|------|
| 激活 | `bg-primary/10` | `text-primary` | `border-primary` |
| 失活 | `bg-muted` | `text-muted-foreground` | `border-transparent` |
| Hover | `bg-muted/80` | — | — |

### 1.5 SourceHealthBanner 颜色

| 状态 | 背景 | 文字 | 左边框 |
|------|------|------|--------|
| `idle` (黄) | `bg-amber-50` / `bg-amber-950/40` | `text-amber-700` / `text-amber-200` | `border-l-amber-500` (3px) |
| `unhealthy` (红) | `bg-red-50` / `bg-red-950/40` | `text-red-700` / `text-red-200` | `border-l-red-500` (3px) |
| 折叠态 | `bg-amber-50` / `bg-amber-950/40` | `text-amber-700` / `text-amber-200` | `border-l-amber-500` (3px) |

### 1.6 SystemSettingsPage 滑块颜色

| 元素 | 亮色 | 暗色 | Tailwind class |
|------|------|------|---------------|
| 轨道 | `#e5e7eb` | `#3a3a3a` | `bg-gray-200` / `bg-gray-700` |
| 活动段 | `#3b82f6` | `#3b82f6` | `bg-blue-500` |
| 滑块手柄 | `#ffffff` | `#e0e0e0` | `bg-white` / `bg-gray-300` |
| 边框 | `#d1d5db` | `#4a4a4a` | `border-gray-300` / `border-gray-600` |

---

## 2. 间距 Token

### 2.1 圆点位置

```css
.source-health-dot {
  position: absolute;
  top: 2px;       /* 距离按钮顶部 2px */
  right: 2px;     /* 距离按钮右侧 2px */
  width: 6px;     /* @1x */
  height: 6px;
  border-radius: 50%;
  z-index: 1;
}
```

### 2.2 圆点与 source 文字的间距

```
  ┌──────────┐
  │  AXUM   ●│
  │          │  ← source 文字与圆点不冲突（圆点 absolute 在右上角）
  └──────────┘
```

- 圆点 z-index: 1（在文字之上但不阻挡 click）
- 圆点 pointer-events: none（点击穿透到 source 按钮）

### 2.3 LogFilterBar 按钮内边距

| 元素 | padding |
|------|---------|
| 按钮 | `px-3 py-1.5` (12px / 6px) |
| 按钮间距 | `gap-1.5` (6px) |
| 整组圆角 | `rounded-md` (6px) |

### 2.4 SourceHealthBanner 间距

| 元素 | padding / margin |
|------|------------------|
| Banner 容器 | `p-3` (12px) |
| Banner 标题 | `pb-2` (8px) |
| Banner 条目间距 | `space-y-2` (8px) |
| 条目内边距 | `p-2` (8px) |
| 条目圆角 | `rounded` (4px) |

### 2.5 SystemSettingsPage 滑块间距

| 元素 | margin / gap |
|------|--------------|
| 滑块组间距 | `space-y-6` (24px) |
| 滑块标签 ↔ 滑块 | `mb-2` (8px) |
| 滑块 ↔ 当前值 | `mt-1` (4px) |
| 滑块 ↔ 范围文字 | `mt-1` (4px) |
| 滑块 ↔ 描述 | `mt-1` (4px) |

---

## 3. 字号 Token

| 元素 | 字号 | 行高 | Tailwind class |
|------|------|------|---------------|
| Source 按钮文字 | 12px | 16px | `text-xs` |
| 圆点 | — | — | (无文字) |
| Tooltip | 12px | 16px | `text-xs` |
| Tooltip 副文 | 11px | 14px | `text-[11px]` |
| Banner 标题 | 14px | 20px | `text-sm font-medium` |
| Banner 条目标题 | 13px | 18px | `text-[13px] font-medium` |
| Banner 条目副文 | 12px | 16px | `text-xs` |
| Banner 操作按钮 | 12px | 16px | `text-xs` |
| 滑块标签 | 14px | 20px | `text-sm font-medium` |
| 滑块当前值 | 13px | 18px | `text-[13px]` |
| 滑块范围 | 12px | 16px | `text-xs text-muted-foreground` |
| 滑块描述 | 12px | 16px | `text-xs text-muted-foreground` |

---

## 4. 动画 Token

### 4.1 圆点状态切换

| 动画 | 时长 | 缓动 | 效果 |
|------|------|------|------|
| 颜色淡入淡出 | 200ms | `ease-out` | 颜色从旧 → 新 |
| 形状变化 | 200ms | `ease-out` | 圆/斜纹/✗ 切换 |
| 缩放 | 150ms | `ease-out` | scale(1) → scale(1.1) → scale(1) |

**实现**：

```css
.source-health-dot {
  transition: background-color 200ms ease-out,
              transform 150ms ease-out;
}
```

**不闪烁原则**：用 `transition` 而非 `@keyframes` 闪烁，避免视觉干扰

### 4.2 Banner 出现 / 消失

| 动画 | 时长 | 缓动 | 效果 |
|------|------|------|------|
| 淡入 | 200ms | `ease-out` | opacity 0 → 1 |
| 滑下 | 200ms | `ease-out` | translateY(-4px) → translateY(0) |
| 淡出 | 200ms | `ease-in` | opacity 1 → 0 |
| 滑上 | 200ms | `ease-in` | translateY(0) → translateY(-4px) |

### 4.3 Banner 折叠 / 展开

| 动画 | 时长 | 缓动 | 效果 |
|------|------|------|------|
| max-height | 200ms | `ease-out` | 0 → auto (用 max-height 估算) |
| 内容淡入 | 200ms | `ease-out` | opacity 0 → 1 (延迟 100ms) |

### 4.4 Tooltip 出现 / 消失

| 动画 | 时长 | 缓动 | 效果 |
|------|------|------|------|
| 淡入 | 100ms | `ease-out` | opacity 0 → 1 |
| 缩放 | 100ms | `ease-out` | scale(0.95) → scale(1) |

### 4.5 性能约束

- 所有动画必须走 `transform` / `opacity`（不触发 layout / paint）
- spec §7.1 性能目标：圆点更新 < 16ms（60 FPS）

---

## 5. 边框 / 圆角 / 阴影

### 5.1 圆点

- 形状：圆形（`border-radius: 50%`）
- 描边：1px solid `rgba(0, 0, 0, 0.2)`（高 DPI 屏视觉补偿）
- 阴影：无

### 5.2 Source 按钮

- 圆角：6px（`rounded-md`）
- 边框：1px solid（激活态）/ transparent（失活态）
- 阴影：无（保持紧凑）

### 5.3 SourceHealthBanner

- 圆角：8px（`rounded-lg`）
- 边框：左边框 3px solid（黄/红）
- 阴影：`shadow-sm`

### 5.4 Tooltip

- 圆角：6px
- 边框：1px solid `border`
- 阴影：`shadow-md`

### 5.5 滑块手柄

- 形状：圆形 / 方形（设计决策：圆形——更友好）
- 尺寸：16×16px（md+）/ 24×24px（sm/xs）
- 边框：1px solid `border`
- 阴影：`shadow-sm`

---

## 6. 暗色 / 亮色双适配矩阵

| 元素 | 亮色 token | 暗色 token | CSS 变量（如有） |
|------|-----------|-----------|----------------|
| 圆点 healthy | `bg-emerald-500` | `bg-emerald-500` | `--source-health-healthy` |
| 圆点 idle | `bg-gray-400` | `bg-gray-500` | `--source-health-idle` |
| 圆点 unhealthy | `bg-red-500` | `bg-red-500` | `--source-health-unhealthy` |
| Banner 背景 idle | `bg-amber-50` | `bg-amber-950/40` | `--banner-idle-bg` |
| Banner 背景 unhealthy | `bg-red-50` | `bg-red-950/40` | `--banner-unhealthy-bg` |
| 滑块轨道 | `bg-gray-200` | `bg-gray-700` | `--slider-track` |
| 滑块活动段 | `bg-blue-500` | `bg-blue-500` | `--slider-active` |

> 暗色主题用 Tailwind `dark:` 前缀或 `next-themes` 切换

---

## 7. 紧凑 UI 规范对齐

按 module-integration §7.2 紧凑模式：

- ✅ 工具栏按钮：图标 + tooltip 优先（圆点不占文字空间）
- ✅ 列表行高：LogFilterBar 按钮 ≤ 28px
- ✅ 卡片内边距：SourceHealthBanner 容器 `p-3` (12px) ≤ 12px
- ✅ 表格行高：N/A（本 change 无表格）
- ✅ 字号：12-14px（caption / body），无 16px+

---

## 8. 视觉验收清单

视觉验收（vision-audit）必查项：

```
[ ] 圆点在 1x 屏可见（2×2 + box-shadow 描边）
[ ] 圆点在 2x/3x 屏清晰（无锯齿）
[ ] 圆点对比度 ≥ 3:1（亮/暗双主题）
[ ] Banner 文字不被圆点遮挡
[ ] Banner 折叠 / 展开动画流畅（200ms）
[ ] 滑块拖动有视觉反馈（气泡 tooltip）
[ ] 暗色主题下所有颜色 token 正常
[ ] 触摸目标 ≥ 32px（md+）/ 44px（sm/xs）
[ ] 文字字号符合 token（无意外大字号）
[ ] 圆点 z-index 不阻挡 source 按钮 click
```

---

## 9. 关联 spec 章节

- [spec.md §6.1 LogFilterBar 改动](../spec.md#61-logfilterbar-改动向后兼容)
- [spec.md §6.3 SourceHealthBanner](../spec.md#63-sourcehealthbanner新增)
- [spec.md §7.1 性能](../spec.md#71-性能)
- [spec.md §7.4 可访问性（a11y）](../spec.md#74-可访问性a11y)
