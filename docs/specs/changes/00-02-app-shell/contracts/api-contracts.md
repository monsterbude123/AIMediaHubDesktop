---
layer: fact
---

# API Contracts — 00-02-app-shell

> 本模块为纯前端 UI 布局，无后端 API 交互

## 状态

- **类型**: 纯前端模块（无 REST/SSE 端点）
- **通信**: Store 间 CustomEvent
- **依赖**: 依赖 00-01-foundation 的 `/api/v1/plugins` 等基础端点

## 备注

- 本模块不直接调用 Tauri API
- 所有后端交互通过 03-01-plugin-system 等下游模块实现