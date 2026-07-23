# 组件模式标准 v1.0

> **项目级标准**: 本文件从 01-scaffold-foundation 和 26-ui-redesign 实现中提炼而来（2026-07-23）— 事实唯一源，所有引用应指向本文件
> **目的**: 所有 UI 组件的 Props 定义、CSS 令牌、测试、Store 使用的统一规范，防止模式漂移
> **适用范围**: 全部前端模块（00-foundation, 01-layout, 02-diagnostic, 03-asset, 04-model, 05-queue, 06-bottom-panel...）
> **创建日期**: 2026-07-23

---

## §1 → Props 接口定义规范

### 1.1 核心原则

所有核心布局组件 **必须接受显式 Props**（纯展示组件），**禁止**直接 import Store。数据由父组件 `DesktopShell`（唯一 Store 读取点）从 Store 取出后通过 Props 注入。

> 契约定义 → `docs/specs/contracts/component-props.md`。本文档规定**如何写**，契约文档规定**写什么**。

### 1.2 必遵守则

| 守则 | 说明 | 违反示例 |
|------|------|---------|
| Props 类型必须显式导出 | `export interface XxxProps` 放在组件文件顶部 | `interface Props`（不导出） |
| 与契约签名一致 | Props 字段名、类型必须与 `docs/specs/contracts/component-props.md` 完全对齐 | 字段改名但不更新契约 |
| 零 Store import | 组件文件内禁止出现 `import { useXxxStore }` | `import { useLayoutStore }` 在 NavLink.tsx |
| Props 优先于 Context | 不引入 Context 绕过 Props 传递 | `createContext()` 当可用 Props 时 |

### 1.3 代码示例

```typescript
// src/components/00-foundation/QuickActionCard.tsx
// ✅ 正确: Props 显式导出 + 零 Store import

import type { LucideIcon } from 'lucide-react';

export interface QuickActionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}

export function QuickActionCard({ icon: Icon, title, description, onClick }: QuickActionCardProps) {
  return (
    <button type="button" onClick={onClick} className="p-4 rounded-lg ...">
      <Icon className="w-5 h-5 mb-3 text-primary" aria-hidden="true" />
      <h3 className="text-sm font-medium mb-1 text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{description}</p>
    </button>
  );
}
```

> 完整源码: `src/components/00-foundation/QuickActionCard.tsx` (30 行)。Props 接口与 `docs/specs/contracts/component-props.md` §6.3 完全一致。

---

## §2 → CSS 令牌使用规范

### 2.1 核心原则

只用 Tailwind class 引用 `@theme` 定义的自定义色，**零硬编码颜色**（如 `#22C55E` / `#0B0E14` / `rgba(...)` 出现在组件 className 中）。

> 令牌定义 → `docs/specs/contracts/design-tokens.md`。

### 2.2 允许 vs 禁止

| 情况 | 示例 | 判定 |
|------|------|:--:|
| Tailwind 语义 class | `bg-card`, `text-muted-foreground`, `border-border` | ✅ 允许 |
| Tailwind 交互色 class | `bg-accent`, `hover:bg-hover`, `bg-primary-muted` | ✅ 允许 |
| 硬编码颜色 | `bg-[#0B0E14]`, `text-[#22C55E]` | ❌ 禁止 |
| 硬编码 rgba | `bg-[rgba(34,197,94,0.10)]` | ❌ 禁止（用 `bg-primary-muted`） |
| 标准 Tailwind 色 | `text-white`, `bg-black` | ⚠️ 不推荐（用 `text-foreground` / `bg-background`） |

### 2.3 代码示例

```tsx
// ✅ 正确: 全程 Tailwind 语义 class
<button
  className={`
    relative w-10 h-10 flex items-center justify-center rounded-lg
    transition-colors duration-150
    ${isActive ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-hover'}
  `}
/>

// ❌ 错误: 硬编码颜色
<button
  className={`
    relative w-10 h-10 flex items-center justify-center rounded-lg
    ${isActive ? 'bg-[#1A2332] text-[#22C55E]' : 'text-[#7C8495] hover:bg-[rgba(255,255,255,0.04)]'}
  `}
/>
```

> 正例来源: `src/components/00-foundation/ActivityBarIcon.tsx` 第 28-32 行，全程使用 `bg-accent` / `text-primary` / `text-muted-foreground` / `hover:bg-hover`。

---

## §3 → contract.test.tsx 契约验证模式

### 3.1 核心原则

每个组件目录的 `__tests__/` 下必须有 `contract.test.tsx`，验证所有组件在**合法 Props 下不抛异常**。

### 3.2 文件结构

```
src/components/{NN}-{name}/__tests__/
├── contract.test.tsx    ← 必含: 传入合法 Props 不抛异常
├── Xxx.test.tsx         ← 单元测试: 交互/样式/状态
└── Yyy.test.tsx
```

### 3.3 contract.test.tsx 最小模板

```typescript
// contract.test.tsx — 验证所有组件 Props 传合法值时不抛异常
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComponentA } from '../ComponentA';
import { ComponentB } from '../ComponentB';

describe('{NN}-{name} components — Contract: 合法 Props 不抛异常', () => {
  it('ComponentA 正常渲染', () => {
    render(<ComponentA prop1="valid" prop2={42} onAction={vi.fn()} />);
    expect(screen.getByText('expected text')).toBeInTheDocument();
  });

  it('ComponentB 正常渲染', () => {
    render(<ComponentB propX="valid" />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});
```

### 3.4 必覆盖项

| 覆盖项 | 说明 |
|--------|------|
| 每个组件 1 个 it | 目录下所有组件逐一测试 |
| 合法 Props | Props 值为合法边界值，不测试非法输入（那是单元测试的职责） |
| getByRole / getByText | 验证渲染产出存在 |
| vi.fn() | 回调 Props 必须传 mock |

> 参考: `src/components/00-foundation/__tests__/contract.test.tsx` — 9 个组件逐一验证，含 loading/empty/error 三态覆盖。

---

## §4 → Store 测试模式

### 4.1 核心原则

Store 测试分两层：**contract 验证接口** + **persist 验证序列化**。

### 4.2 两层结构

| 层 | 目标 | 测试内容 |
|----|------|---------|
| **Contract** | 验证接口完整性 | 每个 Action 调用后状态符合预期、selector 精确性、边界值 |
| **Persist** | 验证序列化正确 | localStorage 读写一致性、版本迁移、非法 JSON 兜底 |

### 4.3 代码示例

```typescript
// Store Contract 测试模式
describe('layoutStore — Contract', () => {
  it('toggleSidebar 切换 Expanded 状态', () => {
    const { toggleSidebar, getState } = useLayoutStore;
    const before = getState().sidebarExpanded;
    toggleSidebar();
    expect(getState().sidebarExpanded).toBe(!before);
  });

  it('breakpoint 默认值为 desktop', () => {
    expect(useLayoutStore.getState().breakpoint).toBe('desktop');
  });
});

// Persist 测试模式
describe('layoutStore — Persist', () => {
  it('序列化后反序列化一致', () => {
    const state = useLayoutStore.getState();
    const json = JSON.stringify({ state, version: 0 });
    const rehydrated = JSON.parse(json);
    expect(rehydrated.state.sidebarExpanded).toBe(state.sidebarExpanded);
  });
});
```

> 契约定义 → `docs/specs/contracts/store-contracts.md`。现有 Store 数量 16 个，原型要求 13 个。

---

## §5 → 5 态覆盖要求

### 5.1 核心原则

每个组件的测试文件必须覆盖 **default / hover / active / empty / error** 五种状态。

> 5 态矩阵定义 → `docs/specs/contracts/interaction-states.md` §1。

### 5.2 00-foundation 5 态对照

| 状态 | 00-foundation 对应 | 测试文件 |
|------|-------------------|---------|
| Default | NavLink 非 active: `text-sidebar-foreground` | `NavLink.test.tsx` L24-28 |
| Hover | QuickActionCard hover: `hover:border-primary/30 hover:bg-accent` | `QuickActionCard.test.tsx` (CSS class 声明) |
| Active | ActivityBarIcon active: `bg-accent text-primary` + 左侧竖条 | `ActivityBarIcon.test.tsx` L31-36 |
| Empty | WelcomeContent 空模块 → EmptyState "暂无可用模块" | `contract.test.tsx` L142-157 |
| Error | WelcomeContent registryError → EmptyState + retry | `contract.test.tsx` (registryError 分支) |

### 5.3 测试编写规范

```
每个组件测试文件必须包含:
  [ ] Default: 正常 Props 渲染
  [ ] Active / isActive=true: active 样式断言
  [ ] Empty: 空数据时对应表现（隐藏或 EmptyState）
  [ ] Error: 错误态（如有）→ 错误消息 + 重试按钮
  [ ] 交互: 点击/键盘事件触发回调

Hover 状态: 如无法用 jsdom 模拟，至少验证 className 包含对应 Tailwind hover: 前缀
```

> 00-foundation 组件测试文件列表: `ActivityBarIcon.test.tsx`, `NavLink.test.tsx`, `QuickActionCard.test.tsx`, `WelcomeHeader.test.tsx`, `RecentItemsList.test.tsx`, `RecentItem.test.tsx`, `QuickStartTips.test.tsx`, `EmptyState.test.tsx`, `ConnectionStatus.test.tsx`, `contract.test.tsx`。

---

## §6 关联文档

| 文档 | 路径 | 关系 |
|------|------|------|
| 组件 Props 契约 | `docs/specs/contracts/component-props.md` | Props 定义权威源 |
| 交互状态契约 | `docs/specs/contracts/interaction-states.md` | 5 态矩阵权威源 |
| 设计令牌契约 | `docs/specs/contracts/design-tokens.md` | CSS 令牌权威源 |
| Store 契约 | `docs/specs/contracts/store-contracts.md` | Store 接口权威源 |
| 模块接入标准 | `docs/standards/module-integration.md` | 同目录平行标准 |
| 00-插件系统模块 | `docs/modules/00-plugin-system.md` §9 | 组件接入模式（本次新增） |

---

## §7 禁止行为

| 禁止 | 替代 |
|------|------|
| 组件内 import Store | Props 注入（由父组件 DesktopShell 统一读取） |
| Props 类型不导出 | `export interface XxxProps` |
| 硬编码颜色在 className | Tailwind 语义 class（`bg-card` / `text-muted-foreground`） |
| 组件目录无 contract.test.tsx | 按 §3 模板创建 |
| 测试只覆盖 default 状态 | 覆盖 5 态: default/hover/active/empty/error |
| Store 测试不验证 persist | 加 persist 序列化一致性测试 |
| 多个组件写在同一文件 | 一个文件一个组件 |
