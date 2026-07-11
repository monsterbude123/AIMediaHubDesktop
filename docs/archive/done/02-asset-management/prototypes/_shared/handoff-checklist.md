# _shared/handoff-checklist.md — 移交清单通用项

> **作用**: 设计→实施移交时常见的 8 个待定项（hover/间距/颜色/动画/圆角/骨架/触摸目标/暗色主题）
> **对应标准**: [standards/module-integration.md §7.6 验证检查清单](../../../standards/module-integration.md)
> **创建日期**: 2026-07-10 | **版本**: v1.0

---

## 1. 通用 8 项

| # | 待定项 | 典型选项 | 决策影响 | 默认建议 |
|---|--------|---------|---------|---------|
| 1 | **hover 缩放比例** | `scale-[1.02]` / `scale-105` / 无缩放 | 卡片交互感 | `scale-[1.02]` (轻微，符合 §7.2 紧凑) |
| 2 | **按钮间距** | `gap-1` / `gap-2` / `gap-3` | 工具栏密度 | `gap-1` (紧凑模式) |
| 3 | **进度条颜色** | `bg-primary` / `bg-blue-500` / 主题色 | 品牌一致性 | `bg-primary` (主题色) |
| 4 | **AIGC 徽标配色** | 蓝 / 紫 / 青 | AIGC 资产识别 | 蓝 `bg-primary/20 text-primary` |
| 5 | **卡片圆角** | `rounded-md` / `rounded-lg` / `rounded-xl` | 视觉风格 | `rounded-lg` (现代感) |
| 6 | **骨架屏动画** | `pulse` / `shimmer` / 静态灰 | 加载体验 | `pulse` (Tailwind 默认) |
| 7 | **触摸目标尺寸** | 32px (md+) / 44px (sm/xs) | 移动端体验 | 32px / 44px (按断点) |
| 8 | **暗色主题** | 单主题 / 双主题 / 跟随系统 | 主题一致性 | 跟随系统 (prefers-color-scheme) |

## 2. 决策矩阵

### 2.1 hover 缩放

| 断点 | 建议 | 理由 |
|------|------|------|
| md+ (≥1024px) | `scale-[1.02]` | 桌面端，缩放轻微，避免视觉跳动 |
| sm/xs | **禁用** | 移动端无 hover 概念，且缩放影响触摸 |

### 2.2 按钮间距

| 场景 | 建议 |
|------|------|
| 工具栏 (ModuleToolbar) | `gap-1` (4px，紧凑) |
| 卡片操作组 (hover overlay) | `gap-2` (8px，触摸友好) |
| 弹窗操作区 (Dialog footer) | `gap-2` 或 `gap-3` |
| 标签 chip 组 | `gap-1.5` (6px) |

### 2.3 圆角规范

| 元素 | 建议 | Tailwind |
|------|------|----------|
| 卡片 | `rounded-lg` (8px) | 现代感 + 紧凑 |
| 按钮 | `rounded-md` (6px) | 紧凑 + 标准 |
| Badge/Chip | `rounded-full` 或 `rounded-md` | 标签全圆，按钮微圆 |
| 弹窗/抽屉 | `rounded-lg` 或 `rounded-none` | macOS 风格全圆，Windows 直角 |

### 2.4 触摸目标（§7.5 强制）

- md+ (≥1024px): 最小 32×32px
- sm (640-1023px): 最小 44×44px
- xs (<640px): 最小 44×44px + 间距 8px

## 3. 在原型文件中引用

```markdown
## 移交清单

→ 通用待定项见 [_shared/handoff-checklist.md](./_shared/handoff-checklist.md)

本文件特有待定项：
- 卡片 hover 缩放比例（建议 1.02）
- 工具栏按钮间距（建议 gap-1）
- 扫描进度条颜色（建议 bg-primary）
```

## 4. 关联文档

- 接入标准 §7 紧凑 UI + §7.5 触摸支持 → [standards/module-integration.md](../../../standards/module-integration.md)
- 响应式契约 → [../responsive-breakpoints.md §5-6](../responsive-breakpoints.md)
