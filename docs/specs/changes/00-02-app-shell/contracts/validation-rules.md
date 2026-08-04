---
layer: fact
---

# Validation Rules — 00-02-app-shell

> 面板尺寸约束与状态校验规则

## 面板尺寸约束

| 面板 | 维度 | 最小值 | 默认值 | 最大值 |
|------|------|:------:|:------:|:------:|
| Sidebar | 宽度 | 200px | 260px | 400px |
| BottomPanel | 高度 | 120px | 180px | 600px |
| RightPanel | 宽度 | 200px | 300px | 400px |

## 响应式断点

| 断点 | 宽度范围 | 行为 |
|------|----------|------|
| Desktop | ≥1024px | 完整布局，分屏+拖拽启用 |
| Tablet | 768-1023px | Sidebar 折叠为图标，禁用分屏 |
| Mobile | <768px | 汉堡菜单+全屏页面栈，禁用分屏+拖拽 |

## 状态校验规则

| 规则ID | 描述 |
|--------|------|
| VAL-01 | Tab ID 必须全局唯一（uuid v4） |
| VAL-02 | SplitNode.sizes 总和必须 = 1.0 |
| VAL-03 | Leaf 必须有 activeTabId |
| VAL-04 | 拖拽落点必须在 WorkbenchArea 边界内 |
| VAL-05 | 移动端强行禁用 draggingTab（强制 null） |