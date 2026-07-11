# 10-app-shell — 原型索引

> 对应 Spec：`../spec.md` | 技术栈：React 19 + Tailwind CSS 4 + shadcn/ui + Zustand
> 字符集：┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼

---

## 阅读顺序

| 顺序 | 文件 | 内容 | 适用角色 |
|------|------|------|---------|
| 1 | `workbench.md` | 全景布局（默认/折叠/面板展开/分屏/移动端/空/加载/错误/拖拽落点 9 状态） | 所有人 |
| 2 | `tab-dragging.md` | 拖拽分屏全流程（抓起→拖拽→9区落点→释放→结果，含 ghost overlay 视觉） | 前端开发 |
| 3 | `module-embedding.md` | 02-asset-management 嵌入 Workbench 后的完整交互视图（8 页面映射） | 全栈开发 + contract-writer |
| 4 | `bottom-panel.md` | 底部面板精细原型（日志/终端/队列/问题/输出 5 Tab + 拖拽高度 + 与 StatusBar 联动） | 前端开发 |
| 5 | `side-effects.md` | 右键菜单、ResizeHandle、ActivityBar tooltip、快捷键、最小尺寸约束 | 前端开发 + QA |

---

## 文件规范

每个原型文件均遵循 5 段必须内容：

```
1. 线框图（ASCII 字符，标实际文字，禁止 [按钮] 等占位符）
2. 交互说明（每个可交互元素：行为 + 触发条件 + 反馈）
3. 样式说明（布局方式 + 响应式断点 + z-index 层级）
4. 状态变化（状态名 / 触发条件 / 线框图差异 / 数据需求）
5. 移交清单（待 ui-ux-pro-max 确认的配色/间距/动效）
```

---

## 全局设计常量（所有原型文件共享）

| 常量 | 值 | 说明 |
|------|-----|------|
| ActivityBar 宽度 | 48px（固定） | 图标栏，不可调整 |
| Sidebar 默认宽度 | 260px | 可拖拽，范围 [200, 400] |
| Sidebar 折叠宽度 | 0px | 仅剩 ActivityBar |
| RightPanel 默认宽度 | 260px | 可拖拽，范围 [200, 400] |
| RightPanel 折叠宽度 | 0px | 默认折叠 |
| BottomPanel 默认高度 | 200px | 可拖拽，范围 [120, 600] |
| BottomPanel 折叠高度 | 0px（StatusBar 可见） | 点击 StatusBar 展开 |
| 分屏最小 Leaf 宽度 | 300px | 小于则禁止继续分屏 |
| 分屏最小 Leaf 高度 | 200px | 小于则禁止继续分屏 |
| 移动端断点 | < 768px | 汉堡菜单模式 |
| 平板断点 | 768px ~ 1023px | Sidebar 自动折叠 |
| 桌面断点 | ≥ 1024px | 完整 Workbench |
| localStorage key 前缀 | `amh.workbench.` | 面板尺寸/折叠持久化 |

---

> 原型评审后 → 移交 ui-ux-pro-max 做高保真视觉 → contract-writer 推导接口数据需求 → implementer 对照实现。
