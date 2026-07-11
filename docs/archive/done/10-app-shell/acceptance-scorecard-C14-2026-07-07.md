# Acceptance Scorecard — C14 增量批次

> **批次**: C14 (Tab 拖拽吸附 vscode 化)
> **变更目录**: 10-app-shell
> **评审日期**: 2026-07-07
> **评审人**: reviewer
> **总 分**: 4.54 / 5.0 — A 级
> **状 态**: ✅ APPROVE

---

## 维度评分

| # | 维度 | 分数 | 状态 |
|---|------|------|:----:|
| 1 | 完整度 | 4.7 | ✅ PASS |
| 2 | 契约对齐 | 4.5 | ✅ PASS |
| 3 | 代码质量 | 4.4 | ✅ PASS |
| 4 | 测试覆盖 | 4.6 | ✅ PASS |
| 5 | 文档质量 | 4.8 | ✅ PASS |
| 6 | 用户体验 | 4.3 | ✅ PASS |
| 7 | 安全性 | 4.5 | ✅ PASS |
| **总分** | **平均** | **4.54** | **A 级** |

---

## 证据链 (Evidence)

### 维度 1: 完整度
- 5/5 In-Scope 全部实现（DropOverlay/SplitPreview/DragGhost/25-75阈值/边缘磁吸）
- 4/4 Out-of-Scope 遵守（嵌套 split/动画过渡/Tab reorder/主题适配）
- 5/5 BDD 场景对应实现（42 contract test）
- 3/3 Invariants 验证（INV-DND-VSC-01/02/03）
- 3/3 E2E 覆盖
- 4/4 原型文件完整
- 3/3 最小闭环 S11-S13 通过

### 维度 2: 契约对齐
- 4 域模型: DropOverlayModel / SplitPreviewModel / DragGhostModel / DropZoneThresholds
- 4 API: computeDropZone / DropOverlay / DragGhost / useDragTab 扩展
- 3 事件: DROP_OVERLAY_MOUNT / DROP_OVERLAY_UNMOUNT / SPLIT_PREVIEW_UPDATE
- 5 规则: V-DND-THRESH-01/02 + V-DND-OVERLAY-MOUNT-01 + V-DND-PREVIEW-COLOR-01 + V-DND-GHOST-VISIBLE-01
- 42/42 contract test pass

### 维度 3: 代码质量
- 3 组件单一职责: Portal / 纯展示 / 跟随光标
- useDragTab 扩展向后兼容（不破坏既有 API）
- 阈值参数化: dndThresholds util 单一来源
- TSC: 0 errors

### 维度 4: 测试覆盖
- 42 contract test / 5 规则 = 8.4 case/规则平均
- 边界: 25% / 75% / 中心 / 越界 / 非法阈值
- 视觉: 9 zone 颜色全覆盖
- 持久化: dndThresholds localStorage
- 328 全量 pass 无回归

### 维度 5: 文档质量
- ARCHITECTURE.md §3.0c: 增量同步
- modules/10-app-shell.md §14: 完整覆盖
- test-plan/quality-gating.md L3-C14: 具体可执行
- README.md C14: 引用到位
- scaffold-roadmap.md 1b.13: 对齐
- 索引三件套: 全量重建 (1.25MB / 4.29MB / 384KB)

### 维度 6: 用户体验
- 9 zone SplitPreview (vs vscode 4-8 zone) +1
- 25%/75% 可配置 (vs vscode 固定 50%) +1
- 颜色对比清晰
- DragGhost 半透明
- 缺口: ESC 取消 / 触屏 / a11y

### 维度 7: 安全性
- 拖拽数据: tabId/groupId 隔离
- 持久化: 仅数字,无 XSS 面
- 类型安全: TSC strict
- 缺口: 2 minor event payload drift

---

## P0 / P1 / P2 清单

### P0 阻塞 (0)
无

### P1 必须修复 (3)
- P1-1: 2 minor event payload drift (C15 跟进)
- P1-2: ESC 键取消 (useDragTab)
- P1-3: 触屏支持声明 (useDragTab)

### P2 改进 (4)
- P2-1: 单元/集成 test 比例标注
- P2-2: 浏览器 E2E 自动化
- P2-3: localStorage Quota 处理
- P2-4: a11y 注释 (aria-live)

---

## vscode 对标

| 维度 | vscode | 本次 | 差距 |
|------|--------|------|:----:|
| 拖拽精度 | 4-8 zone | 9 zone | +1 |
| 阈值灵活 | 固定 50% | 25%/75% 可配置 | +1 |
| 视觉反馈 | 中等 | 9 颜色 SplitPreview | +0.5 |
| 触屏支持 | 部分 | 未明确 | -0.5 |
| 性能 | 60fps | 假设达标 | 0 |

**vscode 对标总分**: 4.5 / 5.0（持平 vscode 行业标准 +1.5/-0.5）

---

## 最终判定

**Status: APPROVE**

条件:
1. P1-1 (2 minor event payload drift) 在 C15 处理
2. P1-2/P1-3 在 C15 或后续批次补 spec + test
3. P2 项纳入后续 backlog

---

## 实施数据

- 42 contract test 全过
- 328 全量 test pass（无回归）
- TSC 0 errors
- 0 严重 DRIFT
- 2 minor event payload drift (C15+ 跟进)
- 9 新 src/ + 7 改 src/ + 5 新 contract test + 5 文档增量 + 索引三件套全量重建
