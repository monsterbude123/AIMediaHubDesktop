---
layer: fact
---

# 00-02-app-shell — Tasks

> 状态: V10 流水线执行清单（基于 spec.md 核心区域 + E2E 场景）
> 关联: [spec.md](spec.md)

## 任务清单

### 核心区域实现

- [ ] T01: C1 — ActivityBar 48px 图标栏 + 模块切换联动
- [ ] T02: C2 — Sidebar 260px 可拖拽抽屉 + 双 Tab 结构
- [ ] T03: C3 — WorkbenchTabBar 支持 Tab 关闭/切换/右键菜单
- [ ] T04: C4 — WorkbenchArea SplitNode 递归分屏树渲染
- [ ] T05: C5 — Tab 拖拽分屏（9-zone 落点检测 + DropOverlay）
- [ ] T06: C6 — RightPanel 右侧抽屉占位（Phase 1）
- [ ] T07: C7 — BottomPanel 可折叠多 Tab 面板（日志/终端/输出）
- [ ] T08: C8 — 响应式断点切换（Desktop/Tablet/Mobile）

### 状态管理

- [ ] T09: layoutStore — 几何状态（宽度/高度/折叠/断点）
- [ ] T10: workbenchStore — Tab 管理 + SplitNode 树
- [ ] T11: panelStore — BottomPanel/RightPanel 状态
- [ ] T12: moduleRegistryStore — 模块注册表 + 解耦原则

### E2E 验证

- [ ] T13: E2E-01 — Tab 拖拽分屏四向检测
- [ ] T14: E2E-02 — 面板折叠与恢复动画
- [ ] T15: E2E-03 — 模块切换与 Tab 联动
- [ ] T16: E2E-04 — 响应式断点自动降级

### Acceptance 验收

- [ ] T17: AC-01~AC-10 — 10 项验收准则全部通过