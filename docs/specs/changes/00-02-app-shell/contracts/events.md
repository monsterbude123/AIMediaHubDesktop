---
layer: fact
---

# Events — 00-02-app-shell

> Store 间通信事件契约

## 事件列表

| 事件名 | 方向 | Payload | 说明 |
|--------|------|---------|------|
| `module:switch` | ActivityBar → Sidebar/TabBar | `{ moduleId: string }` | 模块切换 |
| `tab:open` | TabBar → workbenchStore | `{ moduleId: string, tabId?: string }` | 打开 Tab |
| `tab:close` | TabBar → workbenchStore | `{ tabId: string }` | 关闭 Tab |
| `panel:toggle` | Chevron → layoutStore | `{ panel: 'sidebar' \| 'bottom' \| 'right' }` | 面板折叠 |
| `split:create` | DropOverlay → workbenchStore | `{ direction, targetPane }` | 创建分屏 |
| `split:resize` | ResizeHandle → layoutStore | `{ paneId, delta }` | 调整分屏尺寸 |

## 事件格式

```typescript
interface AppShellEvent extends CustomEvent {
  detail: {
    source: 'activitybar' | 'tabbar' | 'sidebar' | 'resizehandle';
    action: string;
    payload: Record<string, unknown>;
    timestamp: number;
  };
}
```

## 解耦约定

- Shell 组件通过 `window.dispatchEvent` 发送
- 业务模块通过 `window.addEventListener` 订阅
- 反模式：禁止直接 import Shell Store，详见 `../../../../standards/component-patterns.md` §1.1