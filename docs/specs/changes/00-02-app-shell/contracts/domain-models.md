---
layer: fact
---

# Domain Models — 00-02-app-shell

> 模块注册协议（ModuleDef）定义

## ModuleDef 接口

```typescript
interface ModuleDef {
  id: string;           // 模块唯一标识
  name: string;         // 显示名称
  icon: string;         // ActivityBar 图标
  order?: number;       // 排序权重
  component: React.ComponentType;  // WorkbenchArea 渲染组件
  sidebarTabs?: SidebarTabDef[];   // Sidebar 贡献的 Tab
  rightPanelComponent?: React.ComponentType;  // 右侧面板组件
}
```

## SidebarTabDef 接口

```typescript
interface SidebarTabDef {
  id: string;           // Tab 唯一标识
  label: string;        // 显示名称
  icon: string;         // Tab 图标
  component: React.ComponentType;  // Tab 内容组件
}
```

## 解耦原则

1. 业务模块**不感知 Shell 存在**（不 import Shell 组件）
2. Shell **不持有业务状态**
3. 通信方式: Props 入参 + CustomEvent 出参

## 注册示例

```typescript
const modelsModule: ModuleDef = {
  id: 'models',
  name: '模型管理',
  icon: 'cpu',
  order: 2,
  component: ModelsModuleView,
  sidebarTabs: [
    { id: 'explorer', label: '浏览器', icon: 'folder', component: ModelSidebar }
  ]
};
```