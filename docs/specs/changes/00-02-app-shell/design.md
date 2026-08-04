---
layer: fact
---

# 00-02-app-shell — 设计决策

## 关键决策

### D1: 递归 SplitNode 树作为分屏数据模型

**选择**: `Leaf | Split(row/column)` 递归结构
**舍弃**: 扁平 grid 模型（行列独立坐标）
**理由**: 分屏操作本质是树的分裂/合并，递归模型天然表达嵌套关系和尺寸比例传播。VS Code 同样采用此模型。

### D2: 4 个 Zustand Store 严格隔离，而非单一 Store

**选择**: layoutStore / workbenchStore / panelStore / moduleRegistryStore
**舍弃**: 单一巨型 Store
**理由**: 避免不相关状态变更触发全量重渲染。几何状态（像素级）与逻辑状态（Tab 管理）变更频率差异大，隔离后各自订阅精准。

### D3: 原生 HTML5 DnD，零外部依赖

**选择**: 原生 HTML5 Drag and Drop API
**舍弃**: react-dnd / dnd-kit / interact.js
**理由**: Tab 拖拽场景单一（列表项拖动到 Fixed 落点），不需要跨容器抽象。HTML5 DnD 足够覆盖需求，且避免库版本兼容开销。

### D4: DropOverlay 通过 Portal 挂载到 document.body

**选择**: React Portal → document.body
**舍弃**: DOM 内联渲染
**理由**: 拖拽覆盖层需要覆盖所有 Shell 区域（ActivityBar/Sidebar/WorkbenchArea 皆有不同 z-index 层），Portal 挂载到 document.body 天然脱离 DOM 层级约束。

### D5: SplitResizeHandle 零 DOM Reflow

**选择**: mousedown 缓存尺寸 → mousemove 仅读 ref 计算 → mouseup 提交
**舍弃**: mousemove 中 setState 触发 re-render
**理由**: 拖拽分割条时每帧 setState 会导致 React re-render + 浏览器 reflow，高频拖拽下掉帧明显。ref 读写避开 React 渲染管线。

### D6: 模块通过 ModuleDef 注册，Shell 无业务耦合

**选择**: moduleRegistryStore 静态注册表 + Props 入参 / CustomEvent 出参
**舍弃**: 模块直接 import Shell 组件或 Shell 持有模块状态
**理由**: 模块需独立开发测试，不能依赖 Shell 上下文。CustomEvent 是浏览器原生发布-订阅，零依赖，适合 Shell ↔ Module 松耦合通信。

### D7: 6-pane 固定布局，非任意面板系统

**选择**: ActivityBar + Sidebar + WorkbenchTabBar + WorkbenchArea + RightPanel + BottomPanel 固定 6 区域
**舍弃**: 用户可任意拖拽/添加面板
**理由**: VS Code 受众对 6 区域布局有肌肉记忆，固定布局降低复杂度，聚焦核心功能而非布局定制。
