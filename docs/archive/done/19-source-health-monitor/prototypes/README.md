# Prototypes: 19-source-health-monitor

> **5 段必出**: 线框图 / 交互 / 样式 / 状态变化 / 移交清单
> **设计标准**: [standards/module-integration.md](../../../standards/module-integration.md)
> **关联 spec**: [../spec.md](../spec.md)
> **日期**: 2026-07-11

---

## 阅读顺序

```
01-wireframes.md  →  02-interactions.md  →  03-styles.md  →  04-states.md  →  05-handoff.md
   (空间布局)         (交互行为)            (视觉细节)       (状态机)         (设计决策)
```

| 文件 | 内容 | 何时读 |
|------|------|--------|
| **01-wireframes.md** | ASCII 线框图：LogFilterBar 圆点位置、SourceHealthBanner 位置、SettingsPage 滑块位置 | 想了解「东西放在哪里」时 |
| **02-interactions.md** | hover tooltip 文案、点击行为、滑块联动、banner 折叠 | 想了解「用户怎么操作」时 |
| **03-styles.md** | 颜色 token、间距、字号、动画时长、暗色主题 | 实现 CSS / Tailwind 时 |
| **04-states.md** | 三态（healthy/idle/unhealthy）转换图、SourceHealthBanner 状态、联通 API 状态 | 写状态机 / 写测试时 |
| **05-handoff.md** | 已知待定、设计决策、关联 spec 章节 | 评审移交、查决策溯源时 |

---

## 涉及 UI 组件清单

| 组件 | 类型 | 改动 | 文件 |
|------|------|------|------|
| `LogFilterBar` | 修改 | 加 2×2 圆点 + tooltip | `src/components/bottom-panel/logs/LogFilterBar.tsx` |
| `SourceHealthBanner` | 新增 | SseReconnectBanner 下方次级 banner | `src/components/bottom-panel/logs/SourceHealthBanner.tsx` |
| `useSourceHealth` | 新增 | hook 封装活跃度判定 | `src/hooks/useSourceHealth.ts` |
| SystemSettingsPage 扩展项 | 新增 | 「源健康度」分类（3 滑块） | `src/shared/module-registry.tsx` |

---

## 设计原则

1. **圆点不破坏既有布局**：使用 `position: absolute; top: 0; right: 0`，不占用按钮内部空间
2. **零外部依赖**：圆点用纯 div + Tailwind className，不引入 icon 库或新组件库
3. **复用视觉语言**：SourceHealthBanner 颜色/字体/圆角对齐 SseReconnectBanner
4. **暗色 / 亮色双适配**：颜色 token 在两套主题下对比度均 ≥ 3:1
5. **可访问性**：圆点带 `aria-label`，颜色 + 形状双通道（绿/灰/红 + 圆点/斜纹/叉号）

---

## 公共资源

- [_shared/workbench-frame.md](./_shared/workbench-frame.md) — Workbench 公共框图
- [_shared/state-table-template.md](./_shared/state-table-template.md) — 状态表模板
