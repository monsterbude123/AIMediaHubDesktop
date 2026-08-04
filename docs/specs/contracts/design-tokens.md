---
layer: fact
---

# Design Tokens Contract — CSS 令牌契约

> Phase 3: UI/UX 重构 | 来源: prototypes/ 全模块提取  
> 格式: ADDED / MODIFIED / REMOVED | 变更走 ADDITIVE/BREAKING 流程

---

## 1. 核心令牌 — `--aigc-*` CSS 变量

### 1.1 已存在令牌（src/index.css `@theme`）

| Token | 当前值 | 说明 | 变更 |
|-------|--------|------|------|
| `--color-background` | `#0B0E14` | 主背景 | — (UNCHANGED) |
| `--color-foreground` | `#E2E8F0` | 主文字 | — |
| `--color-card` | `#11151C` | 卡片/面板背景 | — |
| `--color-card-foreground` | `#E2E8F0` | 卡片文字 | — |
| `--color-primary` | `#22C55E` | 主色（翡翠绿） | — |
| `--color-primary-foreground` | `#020617` | 主色上文字 | — |
| `--color-secondary` | `#1E293B` | 次要色 | — |
| `--color-secondary-foreground` | `#F8FAFC` | 次要色上文字 | — |
| `--color-muted` | `#161B24` | 弱化背景 | — |
| `--color-muted-foreground` | `#7C8495` | 弱化文字 | — |
| `--color-accent` | `#1A2030` | 强调背景 | MODIFIED — 原型要求 `#1A2332`（hover/active 背景），当前 `#1A2030` 接近但需对齐 |
| `--color-accent-foreground` | `#E2E8F0` | 强调文字 | — |
| `--color-destructive` | `#EF4444` | 危险色 | — |
| `--color-destructive-foreground` | `#F8FAFC` | 危险色上文字 | — |
| `--color-border` | `#1E2430` | 边框 | — |
| `--color-input` | `#161B24` | 输入背景 | — |
| `--color-ring` | `#22C55E` | 聚焦环 | — |
| `--color-popover` | `#191E28` | 弹出层 | — |
| `--color-popover-foreground` | `#F8FAFC` | 弹出层文字 | — |
| `--color-sidebar` | `#0F1218` | 侧栏背景 | — |
| `--color-sidebar-foreground` | `#7C8495` | 侧栏文字 | — |
| `--color-sidebar-accent` | `#1A2030` | 侧栏强调 | — |
| `--color-sidebar-accent-foreground` | `#F8FAFC` | 侧栏强调文字 | — |
| `--color-sidebar-border` | `#1E293B` | 侧栏边框 | — |

### 1.2 ADDED 令牌 — prototypes 要求但当前缺失

| Token | 值 | 用途 | 来源 |
|-------|-----|------|------|
| **`--aigc-accent`** | `rgba(34, 197, 94, 0.10)` | hover/active 背景（合法令牌） | prototypes/00-02-app-shell ActivityBarIcon active: `bg-accent` |
| **`--aigc-elevated`** | `#191E28` | 抬升表面（卡片/对话框） | 已存在 `--color-elevated` → 映射 |
| **`--aigc-elevated-foreground`** | `#E2E8F0` | 抬升表面文字 | — |
| **`--aigc-input`** | `#161B24` | 输入框背景 | 已 = `--color-input` |
| **`--aigc-ring`** | `#22C55E` | 聚焦环 | 已 = `--color-ring` |
| **`--aigc-sidebar-accent`** | `rgba(34, 197, 94, 0.08)` | 侧栏选中背景 | prototypes/00-01-foundation NavLink active: `bg-sidebar-accent` |
| **`--aigc-hover`** | `rgba(255, 255, 255, 0.04)` | 通用 hover 背景 | prototypes 全模块 |
| **`--aigc-active`** | `rgba(255, 255, 255, 0.06)` | 通用 active 背景 | — |
| **`--aigc-overlay`** | `rgba(0, 0, 0, 0.60)` | 模态遮罩 | — |
| **`--aigc-success`** | `#22C55E` | 成功态 | — |
| **`--aigc-warning`** | `#F59E0B` | 警告态 | — |
| **`--aigc-error`** | `#EF4444` | 错误态 | — |
| **`--aigc-info`** | `#3B82F6` | 信息态 | — |

### 1.3 MODIFIED 令牌 — 不一致需修正

| Token | 当前代码值 | 原型要求值 | 差异 |
|-------|-----------|-----------|------|
| `--color-accent` | `#1A2030` | `#1A2332` | 差 2 点蓝通道 → 统一为原型值 `#1A2332` |
| `--color-elevated` | `#191E28` | prototypes 要求 `--aigc-elevated` | 建立映射别名 |
| `--color-sidebar-accent` | `#1A2030` | prototypes NavLink active 要求 `--aigc-sidebar-accent: rgba(34,197,94,0.08)` | sidebar-accent 改为带 primary 色调 |

---

## 2. Tailwind Token 映射表

| CSS Custom Property | Tailwind Utility | 值 |
|---------------------|-----------------|-----|
| `--color-background` | `bg-background` | `#0B0E14` |
| `--color-foreground` | `text-foreground` | `#E2E8F0` |
| `--color-card` | `bg-card` | `#11151C` |
| `--color-primary` | `bg-primary` / `text-primary` / `border-primary` | `#22C55E` |
| `--color-muted` | `bg-muted` | `#161B24` |
| `--color-muted-foreground` | `text-muted-foreground` | `#7C8495` |
| `--color-accent` | `bg-accent` | `#1A2332` (MODIFIED) |
| `--color-border` | `border-border` | `#1E2430` |
| `--color-input` | `bg-input` | `#161B24` |
| `--color-ring` | `ring-ring` | `#22C55E` |
| `--color-popover` | `bg-popover` | `#191E28` |
| `--color-sidebar` | `bg-sidebar` | `#0F1218` |
| `--color-sidebar-foreground` | `text-sidebar-foreground` | `#7C8495` |
| `--color-sidebar-accent` | `bg-sidebar-accent` | `#1A2332` (MODIFIED) |
| `--color-state-success` | `text-state-success` / `bg-state-success` | `#22C55E` |
| `--color-state-warning` | `text-state-warning` | `#F59E0B` |
| `--color-state-error` | `text-state-error` | `#EF4444` |
| `--color-state-info` | `text-state-info` | `#3B82F6` |
| `--color-elevated` | `bg-elevated` | `#191E28` |
| `--color-subtle` | `bg-subtle` / `text-subtle-foreground` | `#1E2430` / `#A0A8B8` |
| `--color-hover` | `bg-hover` | `rgba(255,255,255,0.04)` |

---

## 3. 排版规范

| Token | 值 | 说明 |
|-------|-----|------|
| `--font-sans` | `'Inter', -apple-system, sans-serif` | 正文 | — |
| `--font-mono` | `'JetBrains Mono', 'Fira Code', monospace` | 代码/日志 | — |
| 正文字号 | `11px–14px` | `text-xs` ~ `text-sm` | — |
| 标题字号 | `16px+` | `text-base` ~ `text-2xl` | — |
| 元数据字号 | `10px–11px` | `text-[10px]` ~ `text-[11px]` | — |
| 代码字号 | `11px–12px` | `text-[11px]` ~ `text-xs` | — |

---

## 4. 动效规范

| Token | 值 | 说明 |
|-------|-----|------|
| `transition-colors` | `duration-150` | 颜色过渡 | — |
| `transition-all` | `duration-200` | 面板折叠/展开 | — |
| `duration-300` | `300ms` | SSE banner 滑入/淡出 | — |
| `ease-out` | 缓出曲线 | 对话框入场/离场 | — |
| `animate-spin` | 循环旋转 | 加载中 spinner | — |
| `animate-pulse` | 循环脉冲 | 骨架占位 | — |
| `prefers-reduced-motion` | 禁用 `transition-*` | 无障碍偏好 | — |

---

## 5. 圆角规范

| Token | 值 | 说明 |
|-------|-----|------|
| `--radius` / `--radius-md` | `0.5rem` (8px) | 默认圆角 | — |
| `--radius-sm` | `0.25rem` (4px) | 小圆角（badge/chip） | — |
| `--radius-lg` | `0.75rem` (12px) | 大圆角（卡片） | — |
| `--radius-xl` | `1rem` (16px) | 超大圆角（对话框） | — |
| `rounded-full` | `9999px` | 圆形（badge/dot） | — |

---

## 6. 阴影规范

| Token | 值 | 说明 |
|-------|-----|------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.30)` | 轻微阴影 | — |
| `--shadow-md` | `0 4px 12px rgba(0,0,0,0.40)` | 中等阴影 | — |
| `--shadow-lg` | `0 8px 24px rgba(0,0,0,0.50)` | 大阴影 | — |
| `--shadow-popover` | `0 8px 30px rgba(0,0,0,0.60)` | 弹出层阴影 | — |

---

## 7. 间距规范

| 上下文 | Token | 说明 |
|--------|-------|------|
| 组件内边距 | `p-3` ~ `p-4` (12px–16px) | 卡片/面板 |
| 列表行高 | `h-8` ~ `h-10` (32px–40px) | ≤ 40px 标准 |
| 表格行高 | `h-9` (36px) | ≤ 36px 标准 |
| 图标按钮 | `w-7 h-7` ~ `w-9 h-9` (28px–36px) | ≥ 32px 可点击 |
| 面板最小宽度 | `200px` | Sidebar/RightPanel clamp |
| 面板最大宽度 | `400px` | Sidebar/RightPanel clamp |
| BottomPanel 默认高度 | `144px` (h-36) | — |
| BottomPanel clamp 范围 | `[120, 600]` | — |

---

## 8. `@theme` 最终清单（Implement 阶段写入 src/index.css）

```css
@theme {
  /* ── 基础色板（保留现有 22 个）── */
  --font-sans: 'Inter', -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', 'Fira Code', monospace;
  --color-background: #0B0E14;
  --color-foreground: #E2E8F0;
  --color-card: #11151C;
  --color-card-foreground: #E2E8F0;
  --color-primary: #22C55E;
  --color-primary-foreground: #020617;
  --color-secondary: #1E293B;
  --color-secondary-foreground: #F8FAFC;
  --color-muted: #161B24;
  --color-muted-foreground: #7C8495;
  --color-destructive: #EF4444;
  --color-destructive-foreground: #F8FAFC;
  --color-border: #1E2430;
  --color-input: #161B24;
  --color-ring: #22C55E;
  --color-popover: #191E28;
  --color-popover-foreground: #F8FAFC;
  --color-sidebar: #0F1218;
  --color-sidebar-foreground: #7C8495;
  --color-sidebar-border: #1E293B;

  /* ── MODIFIED ── */
  --color-accent: #1A2332;              /* was #1A2030 */
  --color-accent-foreground: #E2E8F0;
  --color-sidebar-accent: #1A2332;      /* was #1A2030 */
  --color-sidebar-accent-foreground: #F8FAFC;

  /* ── 语义状态色 ── */
  --color-state-success: #22C55E;
  --color-state-warning: #F59E0B;
  --color-state-error: #EF4444;
  --color-state-info: #3B82F6;

  /* ── 辅助表面色 ── */
  --color-elevated: #191E28;
  --color-elevated-foreground: #E2E8F0;
  --color-subtle: #1E2430;
  --color-subtle-foreground: #A0A8B8;

  /* ── 交互色 ── */
  --color-hover: rgba(255, 255, 255, 0.04);
  --color-active: rgba(255, 255, 255, 0.06);

  /* ── 主色变体 ── */
  --color-primary-hover: #16A34A;
  --color-primary-muted: rgba(34, 197, 94, 0.15);

  /* ── 边框变体 ── */
  --color-border-subtle: #161B24;
  --color-border-strong: #2A3040;

  /* ── 遮罩 ── */
  --color-overlay: rgba(0, 0, 0, 0.6);

  /* ── 阴影 ── */
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
  --shadow-md: 0 4px 12px rgba(0, 0, 0, 0.4);
  --shadow-lg: 0 8px 24px rgba(0, 0, 0, 0.5);
  --shadow-popover: 0 8px 30px rgba(0, 0, 0, 0.6);

  /* ── 圆角 ── */
  --radius: 0.5rem;
  --radius-sm: 0.25rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;
  --radius-xl: 1rem;
}
```
