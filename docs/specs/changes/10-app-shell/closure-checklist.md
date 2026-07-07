# 10-app-shell — 最小业务闭环检查清单

> **Change**: `10-app-shell` | **来源**: Spec S1-S7 + tasks.md 25 任务
> **使用**: implementer 编码完成后、reviewer 审查时逐项打勾。
> **铁律**: P0 闭环全部 ✅ 才可进 Review；任一 ❌ → 🛑 回流 implementer。

---

## P0 不可降级闭环

### S1: 打开应用 → 显示 Workbench WelcomePanel

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S1.1 | AppShell 渲染 ActivityBar + WelcomePanel，无报错 | T5, T6 | 页面渲染成功率 100%（5 次刷新） |
| S1.2 | ActivityBar 渲染所有已注册模块图标（资产/AI服务/任务/标签/设置） | T1, T2, T6 | `moduleRegistryStore.modules.size >= 1` |
| S1.3 | WelcomePanel 显示欢迎文案 + 模块快捷入口列表 | T8 | 文案非占位符（非 lorem ipsum） |
| S1.4 | StatusBar 显示且无 JavaScript 错误 | T5 | `statusBarStore` 初始化成功 |

> **通过标准**: S1.1~S1.4 全部 ✅

---

### S2: 点击 ActivityBar「资产」图标 → Sidebar 展开显示 Explorer/Filter

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S2.1 | 点击图标 → Sidebar 动画滑入（ease-out 200ms） | T6, T7 | 展开动画完成，无布局抖动 |
| S2.2 | Sidebar 顶部显示模块名称「资产管理」 | T6, T7 | 标题与 ModuleDef.name 一致 |
| S2.3 | Sidebar 内渲染 Explorer Tab + Filter Tab | T2, T7, T22 | Tab 可点击切换，内容区域跟随 |
| S2.4 | 模块未提供对应 sidebarTab → Sidebar 显示空状态提示 | T2 | 空状态文案非空 |
| S2.5 | 图标高亮（active 样式） | T6 | 点击前后 `aria-current` 变化 |

> **通过标准**: S2.1~S2.5 全部 ✅

---

### S3: WorkbenchTabBar 出现「资产管理」Tab，WorkbenchArea 渲染资产模块主视图

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S3.1 | 点击 ActivityBar → `workbenchStore.openModule()` 触发 | T10 | `workbenchStore.tabs.length >= 1` |
| S3.2 | TabBar 渲染「资产管理」Tab（含图标+标题） | T10 | Tab title = ModuleDef.name，icon 非空 |
| S3.3 | Tab 点击可激活，高亮样式正确 | T10, T11 | `workbenchStore.activeTabId` 更新 |
| S3.4 | WorkbenchArea 渲染 `AssetsModuleView`（或占位组件） | T8, T22 | 渲染非空白，组件存在 |
| S3.5 | 再次点击同一 ActivityBar 图标 → 不重复打开 Tab | T10 | `workbenchStore.tabs` 长度不变 |

> **通过标准**: S3.1~S3.5 全部 ✅

---

### S4: 点击 ActivityBar「AI服务」图标 → 新增 AI 服务 Tab

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S4.1 | 点击「AI服务」→ WorkbenchTabBar 新增 Tab | T10 | `workbenchStore.tabs.length` +1 |
| S4.2 | AI 服务 Tab 自动激活，上一个 Tab 保持（不关闭） | T10 | `activeTabId` 指向新 Tab |
| S4.3 | Sidebar 切换到 AI 服务对应的 sidebarTabs | T7, panelStore | `panelStore.activeSidebarTabByModule['ai-services']` 更新 |
| S4.4 |WorkbenchArea 切换到 AI 服务视图 | T8, T22 | 非空白渲染 |

> **通过标准**: S4.1~S4.4 全部 ✅

---

### S5: 拖拽 AI 服务 Tab 到右侧 → 屏幕分屏，两模块并行

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S5.1 | 拖拽 Tab → 触发 `dragstart` → 显示 ghost 预览 | T14 | ghost 图像非空，位置跟随鼠标 |
| S5.2 | 拖到右侧区域 → DropZone 高亮「right」指示器 | T14, T15 | 指示器几何区域覆盖 >80% 目标区 |
| S5.3 | 释放 → `splitTab()` → `workbenchStore.root` 从 Leaf 变为 Split(row) | T15, T16 | `root.type === 'split'` 且 `root.direction === 'row'` |
| S5.4 | 分屏后两个 Leaf 各渲染独立 Tab | T8, T16 | 两个渲染区均非空 |
| S5.5 | 分屏分割线可拖拽调整宽度 | T8 | `resize splitter` 拖动后 `sizes` 变化 |
| S5.6 | 关闭分屏中所有 Tab → 回到单 Leaf 状态 | T10, T12 | `root.type === 'leaf'` |

> **通过标准**: S5.1~S5.6 全部 ✅

---

### S6: 点击 StatusBar 展开按钮 → BottomPanel 展开，显示日志/队列

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S6.1 | 点击 StatusBar 展开按钮 → BottomPanel 从底部滑入 | T17, T18 | 动画完成，高度 = `bottomPanelHeight` |
| S6.2 | BottomPanel 顶部渲染 Tab（日志/终端/输出/问题/队列） | T18, T19 | Tab 数量 >= 1 |
| S6.3 | 切换 Tab → 内容区域更新为对应占位组件 | T19 | 内容非空，Tab 切换响应 < 100ms |
| S6.4 | 点击折叠按钮 → BottomPanel 收起 | T17 | `bottomPanelOpen === false` |
| S6.5 | BottomPanel 打开时 StatusBar 高度不变 | T5, T17 | StatusBar 仍 28px |

> **通过标准**: S6.1~S6.5 全部 ✅

---

### S7: 窗口缩小到 < 768px → 移动端自适应

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S7.1 | 窗口 < 768px → `layoutStore.isMobile === true` | T20 | `matchMedia` 触发，响应 < 200ms |
| S7.2 | ActivityBar 收起为汉堡菜单图标 | T21 | 汉堡菜单可点击展开 |
| S7.3 | 汉堡菜单展开后显示模块列表（垂直排列） | T21 | 列表包含所有已注册模块 |
| S7.4 | 点击模块 → 全屏模块栈（无分屏） | T21 | 单 Tab 全屏渲染 |
| S7.5 | 窗口恢复 > 768px → 回到桌面布局 | T20 | `isMobile === false`，分屏恢复 |
| S7.6 | 移动端不启用拖拽 | T14, T21 | `draggable` 属性为 false |

> **通过标准**: S7.1~S7.6 全部 ✅

---

## P0 总门禁

```
S1 ✅ + S2 ✅ + S3 ✅ + S4 ✅ + S5 ✅ + S6 ✅ + S7 ✅
  → 🟢 CLOSURE GATE PASS → 可进入 Review

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号
```

---

## P1 有条件降级闭环（Review 时不阻塞，但需标注）

| # | 闭环 | 降级条件 |
|---|------|---------|
| P1.1 | 拖拽落点 9 区域全部高亮正确 | 至少 center/left/right/up/down 5 区域正确即可通过 |
| P1.2 | RightPanel 打开显示元数据 | Phase 1 提供占位组件即可，无需真实数据绑定 |
| P1.3 | 模块注册协议完整验证（所有字段 non-nullable） | `ModuleDef` 核心字段（id/name/icon/component）完整即可 |
| P1.4 | Style 常量使用 CSS 变量 | 关键尺寸（ActivityBar 48px/Sidebar 260px）使用变量即可 |

---

## 非闭合项（本 change 明确不验证，留给下游 change）

| 项 | 说明 | 负责 change |
|----|------|------------|
| 资产扫描/上传功能 | 资产模块内部逻辑 | `02-asset-management` |
| AI 服务配置 | AI 服务模块内部逻辑 | `04-ai-services` |
| 任务创建/调度 | 任务队列模块内部逻辑 | `05-task-queue` |
| 标签维度树渲染 | 标签模块内部逻辑 | `06-tag-system` |
| 日志/终端真实数据流 | BottomPanel 占位组件 | 各模块自行贡献 BottomPanel Tab |
| Monaco/xterm.js 编辑器 | 非本 change 范围 | 后续终端/编辑器 change |
| 命令面板 / 快捷键 | 非本 change 范围 | 交互系统 change |
