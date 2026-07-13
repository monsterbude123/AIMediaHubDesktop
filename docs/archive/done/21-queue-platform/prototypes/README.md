# Prototypes Index: 21-queue-platform

> **Change**: 21-queue-platform | **阶段**: V8 Phase 3 Spec（V8 §1 涉及 UI 必画原型）| **日期**: 2026-07-13
> **关联**: [proposal.md §12 原型路径映射](../proposal.md) · [spec.md](../specs/queue-platform/spec.md) · [16 prototype 基线](../../../archive/done/16-bottom-panel-queue/prototypes/queue-view.md)

---

## 原型清单

| # | 名称 | 路径 | 状态 | 关联 Spec |
|---|------|------|:----:|----------|
| 1 | **TaskPlatformView 多模块视图** | [queue-platform.md](queue-platform.md) | ✅ | B-S1~B-S7 + C-S1~C-S2 |

## 原型 5 段必含验证

| 段 | 验证 | 状态 |
|----|------|:----:|
| 1. 线框图 | ASCII 线框图 6 张（视图模式总览 + grouped + switcher + mixed + 4 状态 + 09/18 差异化）| ✅ |
| 2. 交互说明 | 每个图含触发 + 反馈 + 持久化 | ✅ |
| 3. 样式说明 | 颜色 / 字体 / 间距与 16 + module-integration v1.2 §7 对齐 | ✅ |
| 4. 状态变化 | E-1~E-5 4 状态矩阵 + 部分 module 错误 | ✅ |
| 5. 移交清单 | 10 项待定项明确处理方 | ✅ |

## 4 状态 ASCII 验证

| 状态 | 路径 | 状态 |
|------|------|:----:|
| 默认（ready）| queue-platform.md §E-1 | ✅ |
| 加载中（loading）| queue-platform.md §E-2 | ✅ |
| 空数据（empty）| queue-platform.md §E-3 | ✅ |
| 错误（error）| queue-platform.md §E-4 | ✅ |
| 部分 module 错误 | queue-platform.md §E-5（21 增量）| ✅ |

## 层次 1+2 验证（仅线框图 + 交互 + 样式）

- ✅ 层次 1：线框图（6 张 ASCII）
- ✅ 层次 2：交互说明 + 样式说明
- ❌ 层次 3：配色 / 动效（按 spec-writer 强制注入协议，仅 implementer 阶段实现）

## 复用基线

- **16 prototype 图 4**：BottomPanel Queue Tab 默认/列表状态（容器 + 表头 + 5 列布局 + 批量工具栏）
- **16 prototype 图 A**：状态变更乐观更新（running → cancelling → cancelled 过渡视觉）
- **16 prototype 图 B**：空数据状态（✨ "队列为空"）
- **16 prototype 图 C**：StatusBar 联动（点击 [📋 N 任务] 展开）
- **16 prototype 图 D**：加载骨架
- **16 prototype 图 E**：错误态

> 本原型为 16 prototype 的**多模块扩展**，**不重画主结构**。实施时按本文件 + 16 prototype 联合实现。

## 实施时严格遵循

1. 主结构 + 表头 + 操作按钮位置 **完全沿用** 16 图 4
2. 仅升级：视图模式切换器（顶部）+ 3 视图模式渲染 + module tag 列
3. 视觉规范：字体 / 行高 / 边框 / 进度条 与 16 一致
4. 21 差异化列：09 model 显示「速度/ETA」，diagnostic 显示「Level/Source/描述」

---

> **作者**: spec-writer (V9.3 委派，sub-agent 环境无 run_subagent 工具，直接产出原型以保证 prototypes/ 非空)
> **下一步**: 用户审批 spec + prototypes → contract-writer（queue-integration.md + contracts/）→ planner
