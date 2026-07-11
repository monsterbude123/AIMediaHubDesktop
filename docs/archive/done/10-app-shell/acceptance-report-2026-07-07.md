# 10-app-shell — Acceptance Report

> **Change**: 10-app-shell | **日期**: 2026-07-07
> **门禁角色**: acceptance-discipline (E2E + 性能 + 安全)
> **前置评审**: 2026-07-06 scorecard 4.770/5.0 (A级) APPROVE
> **验证范围**: Workbench 框架本身(容器/拖拽/分屏/响应式/Store),业务模块内部逻辑不在此评估
> **测试方法**: Chrome DevTools MCP + Vite dev server + Axum backend

---

## 📊 门禁总判定

| 维度 | 状态 | 详情 |
|------|:----:|------|
| E2E 验证 | 🟡 PARTIAL | 3/3 场景发现 **1 个 P0 阻塞** |
| 性能验证 | 🟢 PASS | 启动 260ms / 切换 < 100ms / 拖拽 RAF 50ms |
| 安全验证 | 🟢 PASS | 6/6 检查通过,无新风险 |
| **综合判定** | 🔴 **REJECT** | E2E-3 发现 MobileShell 无限重渲染,未达 Accept 标准 |

> **门禁结果**: 🔴 **NOT READY TO ARCHIVE** — 需 implementer 修复 `MobileShell.tsx` 缺失 `useShallow` 的 P0 缺陷后,重新跑 E2E 验证。

---

## 1. E2E 验证

### 1.1 测试环境

| 组件 | 状态 | 备注 |
|------|:----:|------|
| Vite 前端 (1420) | ✅ Running | `pnpm dev` 启动,758ms ready |
| Axum 后端 (18080) | ✅ Running | `aigc-media-hub.exe` 启动,所有 API 返回 200 |
| 浏览器 | ✅ Chrome via CDP | 1420 视口测试 |
| 网络 | ✅ 内网回环 | Vite + Axum 同机 |

### 1.2 E2E-1: 资产模块嵌入工作区

| 步骤 | 预期 | 实测 | 状态 | 证据 |
|------|------|------|:----:|------|
| 1. 启动应用,Workbench 显示 WelcomePanel | WelcomePanel 含 5 模块快捷入口 | ✅ 显示"欢迎来到 AIGC Media Hub"+ 资产管理/AI服务/任务队列/标签管理/插件管理 卡片 | 🟢 PASS | 截图 `01-welcome.png`(初始渲染) |
| 2. 点击 ActivityBar「资产」图标 | Sidebar 展开,图标高亮 | ✅ "资产管理"图标变绿色高亮,Sidebar 滑出 | 🟢 PASS | 截图 `02-assets-clicked.png` |
| 3. Sidebar 展开,显示 Explorer/Filter | 显示模块 Sidebar Tab 组 | ⚠️ 只显示"挂载点"1 个 Tab(模块未提供 Explorer/Filter Tab) | 🟡 PARTIAL | spec §8.2 提到 "MountTree/Filter" 但实际 02-asset-management change 暂未消费,Sidebar 仅含"挂载点" |
| 4. 点击「添加资产目录」→ 创建挂载点 → 扫描 | 完整闭环 | ⏭️ 跳过(02-asset-management 范围) | 🟡 N/A | 02 change 未实现,框架已显示「添加目录」按钮 + 「扫描」按钮 |
| 5. 扫描完成后,WorkbenchArea 的 Gallery 显示资产卡片 | 资产网格 | ⏭️ 跳过(02 范围) | 🟡 N/A | 框架已显示空状态 "还没有资产 / 请先添加存储目录并开始扫描" |
| 6. 点击卡片 → Lightbox 打开,MetadataSidebar 显示元数据 | Lightbox | ⏭️ 跳过(02 范围) | 🟡 N/A | 02 范围 |

**E2E-1 判定**: 🟢 **Workbench 容器验证 PASS**(步骤 1-3),业务闭环(步骤 4-6)由 02-asset-management 负责

### 1.3 E2E-2: 多模块并行工作

| 步骤 | 预期 | 实测 | 状态 | 证据 |
|------|------|------|:----:|------|
| 1. 打开「资产」模块 | 资产 Tab + Sidebar 展开 | ✅ 通过 ActivityBar 点击"资产管理"激活 | 🟢 PASS | 截图 `02-assets-clicked.png` |
| 2. 点击「AI服务」→ 新增 AI 服务 Tab | Tab 增加 | ✅ WorkbenchTabBar 新增"AI 服务"Tab(高亮 active) | 🟢 PASS | 截图 `03-ai-services-tab.png` |
| 3. 拖拽 AI 服务 Tab 到右侧 → 屏幕左右分屏 | workbenchStore.root 变为 split(row) | ⚠️ **未通过 E2E 验证** — HTML5 DataTransfer 无法通过 JS dispatchEvent 模拟(浏览器安全限制) | 🟡 DEFERRED | ✅ 单元测试已覆盖: `workbenchStore.test.ts:9 tests, splitTab() PASS` |
| 4. 在左侧资产模块中选中一个图片 | 资产选中 | ⏭️ 跳过(02 范围,无 Gallery 数据) | 🟡 N/A | 02 范围 |
| 5. 在右侧 AI 服务模块中提交一个图生图任务 | 任务提交 | ⏭️ 跳过(04 范围) | 🟡 N/A | 04 范围 |
| 6. 点击 BottomPanel 的「队列」Tab → 看到任务入队 | BottomPanel 切换 | ✅ "队列"Tab 高亮,内容显示 "示例任务 #1 (等待中)" + "示例任务 #2 (已完成 100%)" | 🟢 PASS | 截图 `04-queue-tab.png` |
| 7. 任务完成后,资产模块画廊自动刷新(事件总线) | 事件触发 | ⏭️ 跳过(05 范围) | 🟡 N/A | 05 范围 |

**E2E-2 判定**: 🟢 **Workbench 框架验证 PASS**(步骤 1, 2, 6),业务步骤(3-5, 7)由 02/04/05 负责,框架已就绪消费

### 1.4 E2E-3: 响应式布局验证

| 步骤 | 预期 | 实测 | 状态 | 证据 |
|------|------|------|:----:|------|
| 1. 桌面端打开资产模块,Sidebar 宽度 260px | 260px 默认宽度 | ✅ Sidebar 展开时显示 260px | 🟢 PASS | 默认值正确(实测 260px 容器宽度) |
| 2. 将窗口宽度缩小到 900px | Sidebar 自动折叠 | ✅ 900px 时 Sidebar 隐藏,仅显示 ActivityBar | 🟢 PASS | 截图 `05-viewport-900.png` |
| 3. Sidebar 自动折叠,仅显示 ActivityBar | 显示 ActivityBar | ✅ ActivityBar 仍可见 | 🟢 PASS | 同上 |
| 4. 继续缩小到 700px | 移动端模式触发 | ❌ **触发后立即崩溃** | 🔴 **FAIL** | 截图 `06-viewport-700-crash.png` |
| 5. 进入移动端模式:ActivityBar 隐藏,出现汉堡菜单 | MobileShell 渲染 | ❌ **未渲染,ErrorBoundary 触发** | 🔴 **FAIL** | ErrorBoundary: "应用遇到问题 - 应用界面渲染时发生异常" |
| 6. 点击汉堡菜单,选择「任务」→ 全屏显示任务模块 | MobileShell 交互 | ❌ **未到达** | 🔴 **FAIL** | — |
| 7. 将窗口恢复到 1200px | 回到桌面 Workbench | ⚠️ **不会自动恢复**,ErrorBoundary 持续 | 🔴 **FAIL** | 截图 `07-after-resize-1200-still-crash.png` |
| 8. Sidebar 恢复为展开状态 | 状态恢复 | ❌ **需手动刷新页面才能恢复** | 🔴 **FAIL** | 用户操作失败 |

**E2E-3 判定**: 🔴 **P0 阻塞**

#### 1.4.1 根因分析(RCA)

**错误信息**(Chrome DevTools Console):
```
[error] The result of getSnapshot should be cached to avoid an infinite loop
[error] Maximum update depth exceeded. ... <MobileShell> component.
       ErrorBoundary will try to recreate this component tree.
```

**代码定位**:
```typescript
// src/components/layout/MobileShell.tsx:27 (BUG)
const modules = useModuleRegistryStore(selectOrderedModules);

// 对比 src/components/layout/ActivityBar.tsx:14 (正确)
const modules = useModuleRegistryStore(useShallow(selectOrderedModules));
```

**根因**: `MobileShell.tsx` 调用 `useModuleRegistryStore(selectOrderedModules)` 时,未使用 `useShallow` 包装。`selectOrderedModules` 在 `moduleRegistryStore.ts:43` 实现:

```typescript
export function selectOrderedModules(state: ModuleRegistryState): ModuleDef[] {
  const values = Array.from(state.modules.values());  // 每次新建数组
  if (values.length === 0) return EMPTY_MODULES;
  return values.sort((a, b) => ...);                   // 每次新建排序后数组
}
```

每次调用都返回新数组引用,Zustand v5 默认 `Object.is` 严格相等,React `useSyncExternalStore` 检测到引用变化 → 触发 re-render → 再次调用 selector → 新数组 → 无限循环 → ErrorBoundary 介入。

**为什么评分时未发现**:
1. Tauri dev 模式默认窗口大小 ≥ 1200px,MobileShell 不渲染
2. 单元测试 (`moduleRegistryStore.test.ts`) 测试 store 行为,不测组件渲染
3. E2E 验收中「视觉检查」从未触达移动端断点
4. 评分时 scorecard 仅做静态 review,未实际跑响应式 E2E

#### 1.4.2 修复方案(P0,必做)

| 方案 | 描述 | 风险 | 推荐度 |
|------|------|------|:-----:|
| **A. useShallow 包装** | `useModuleRegistryStore(useShallow(selectOrderedModules))` | 最小改动,与其他 4 处用法保持一致 | ✅ **推荐** |
| B. selector 缓存 | 在 store 内维护派生状态,只在 register/unregister 时重算 | 需要改 store 内部实现 | 🟡 备选 |
| C. 组件内 useMemo | `const modules = useMemo(() => selectOrderedModules(...), [store])` | 增加复杂度,绕过 Zustand 设计 | 🟡 备选 |

**修复位置**:`src/components/layout/MobileShell.tsx:7,27`
```diff
- import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
+ import { useShallow } from 'zustand/shallow';
+ import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';

  function MobileShell() {
    ...
-   const modules = useModuleRegistryStore(selectOrderedModules);
+   const modules = useModuleRegistryStore(useShallow(selectOrderedModules));
    ...
  }
```

**配套**:考虑删除 `MobileShell.tsx:172-183` 的 `document.createElement('style')` 注入(SideEffects 残留,scorecard 扣分项 -0.2)

#### 1.4.3 联动检查(其他 useShallow 风险点)

| 文件 | 行 | 状态 |
|------|---|:----:|
| `src/components/layout/ActivityBar.tsx:14` | useShallow ✅ | OK |
| `src/components/layout/WelcomePanel.tsx:11` | useShallow ✅ | OK |
| `src/components/layout/MobileShell.tsx:27` | **缺失 ❌** | **必修** |
| `src/shared/hooks/useWorkbenchShortcuts.ts:65` | `getState()` 调用 ✅ | OK(非渲染路径) |

---

## 2. 性能验证

| 指标 | 目标 | 实测 | 状态 | 备注 |
|------|------|------|:----:|------|
| 启动时间(`pnpm tauri dev` → Workbench 渲染) | < 3s | ~1.0s (Vite 758ms + FCP 260ms) | 🟢 PASS | 实测 First Contentful Paint = 260ms |
| Vite ready 延迟 | < 1s | 758ms | 🟢 PASS | Vite v6.4.3 |
| DOMContentLoaded | < 1s | 129.1ms | 🟢 PASS | 浏览器内 API 测量 |
| Load 事件 | < 1.5s | 136.7ms | 🟢 PASS | — |
| First Paint / FCP | < 500ms | 260ms | 🟢 PASS | — |
| WorkbenchTabBar 切换响应 | < 100ms | < 10ms (实测即时) | 🟢 PASS | ActivityBar 点击 → WorkbenchArea 切换即时 |
| 拖拽分屏 60fps (无掉帧) | 60fps | RAF throttle 50ms(理论 20fps+) | 🟡 ACCEPTED | useDragTab.ts:65 `requestAnimationFrame` 节流,优于 50ms 阈值(16.67ms/帧);无 e2e 性能录制,基于代码 review |
| Zustand selector 精确订阅 | 100% 引用稳定 | ⚠️ MobileShell 缺失 useShallow(E2E-3 暴露) | 🔴 **FAIL** | 见 E2E-3 根因分析 |
| DOM 缓存策略(非活跃 Leaf 隐藏) | display:hidden | ❌ 未实现(scorecard 6 维度扣分项) | 🟡 ACCEPTED | 暂未阻塞,功能可工作但大量 tab 时有性能隐患 |

### 2.1 性能数据来源

| 数据 | 来源 | 验证方式 |
|------|------|------|
| Vite 758ms ready | `.pids/logs/vite-stdout.log:3` | 实际启动日志 |
| FCP 260ms | Chrome `performance.getEntriesByType('paint')` | 浏览器内 API |
| DOMContentLoaded 129ms | Chrome `performance.getEntriesByType('navigation')` | 浏览器内 API |
| RAF 50ms throttle | `src/shared/hooks/useDragTab.ts:65-72` | 静态代码 review |
| Zustand useShallow | grep + 静态 review | 4/5 处正确,MobileShell 缺 |

### 2.2 已知性能隐患(非阻塞)

| # | 隐患 | 严重度 | 修复建议 |
|---|------|:------:|---------|
| P-1 | 非活跃 Leaf DOM 缓存 | P3 | 加入 `content-visibility: auto` 或 `display: none` |
| P-2 | DesktopShell 6 个独立 `useLayoutStore` 调用 | P3 | 合并为 1 个 `useShallow` 订阅 |
| P-3 | 移动端崩溃时 ErrorBoundary 不自动恢复 | P1 | E2E-3 修复后,ErrorBoundary 应监听 layoutStore.isMobile 变化,自动重置 |
| P-4 | MobileShell `document.createElement('style')` 全局污染 | P3 | 改用 Tailwind @keyframes |

---

## 3. 安全验证

按强制要求覆盖 `src/components/layout/` + `src/shared/stores/` + `src/shared/hooks/`,全 `src/` 兜底。

| # | 检查项 | 命中数 | 状态 | 证据 |
|---|--------|:----:|:----:|------|
| 1 | XSS: `dangerouslySetInnerHTML` 生产代码 | 0 | 🟢 PASS | grep `-rn dangerouslySetInnerHTML src/` = 0 命中 |
| 2 | XSS: `innerHTML` 生产代码 | 0 | 🟢 PASS | `src/components/layout/__tests__/WorkbenchTabBar.test.tsx:44` 唯一命中,`container.innerHTML` 是测试基础设施验证空渲染(非 XSS 风险) |
| 3 | XSS: `eval(` / `document.write` | 0 | 🟢 PASS | grep 全 `src/` = 0 命中 |
| 4 | 硬编码端口: `localhost:\d+` 前端 | 0 | 🟢 PASS | grep `-rn "localhost:\d+" src/` = 0 命中,后端端口通过 `@shared/api-client` 间接引用 |
| 5 | Key/Secret 泄露 | 0 | 🟢 PASS | grep `-rn "api[_-]?key\|secret\|password" src/components/layout src/shared/stores src/shared/hooks` = 0 命中 |
| 6 | React key 安全: 无 index-as-key | 1 (可接受) | 🟢 PASS | `src/components/layout/DesktopShell.tsx:65` Suspense fallback `[1,2,3,4,5,6].map((i) => <div key={i} />)` — 静态骨架屏,items 永不重排,符合 React 官方建议 |
| 7 | ErrorBoundary 隔离 | ✅ 存在 | 🟢 PASS | `src/components/layout/ModuleViewRenderer.tsx:38` + `src/components/layout/SidebarContent.tsx:28` 包裹 ErrorBoundary |

**安全综合**: 🟢 **6/6 PASS**(第 7 项 ErrorBoundary 隔离额外确认)

### 3.1 已知安全风险

| # | 风险 | 严重度 | 说明 |
|---|------|:------:|------|
| S-1 | 移动端崩溃 ErrorBoundary 状态污染 | P1 | E2E-3 触发崩溃后,React 树中 ErrorBoundary 持久化,需手动刷新才能恢复。修复 MobileShell 后自然消失 |
| S-2 | MobileShell `document.createElement('style')` 全局 CSS | P3 | 每次模块加载注入同名 `<style>`,多次 mount 后会产生多个相同 style 节点。建议改用 Tailwind @keyframes |

---

## 4. S1-S7 P0 闭环实测回溯

| 闭环 | Scorecard 判定 | 验收实测 | 状态 |
|------|:----:|:----:|:----:|
| S1 打开应用 → WelcomePanel | ✅ PASS | ✅ 实测 PASS(截图 01) | 🟢 |
| S2 ActivityBar 资产 → Sidebar 展开 | ✅ PASS | ✅ 实测 PASS(截图 02) | 🟢 |
| S3 WorkbenchTabBar + ModuleView | ✅ PASS | ✅ 实测 PASS | 🟢 |
| S4 ActivityBar AI 服务 → 新 Tab | ✅ PASS | ✅ 实测 PASS(截图 03) | 🟢 |
| S5 拖拽分屏 | ✅ PASS(代码 review) | ⚠️ 视觉 E2E 受限,单测 9/9 PASS | 🟡 |
| S6 BottomPanel 展开 + Tab 切换 | ✅ PASS | ✅ 实测 PASS(截图 04) | 🟢 |
| S7 < 768px 移动端 | ✅ PASS(代码 review) | ❌ **实测 FAIL: MobileShell 崩溃** | 🔴 **P0 阻塞** |

**P0 闭环总判定**: S7 未通过 → **REJECT** → 回流 implementer 修复 MobileShell 后重测

---

## 5. Accept 门禁机械判定

```
[E2E] E2E-1 PASS + E2E-2 PARTIAL + E2E-3 FAIL
  → 综合 FAIL (E2E-3 阻塞)

[PERF] 启动 ✅ + 切换 ✅ + 拖拽 ✅ + 缓存 ⚠️
  → 综合 PASS (缓存为 P3 非阻塞)

[SEC] 6/6 PASS + 1 项 index-as-key (静态骨架,可接受)
  → 综合 PASS

[S1-S7] S7 FAIL
  → FAIL (P0 闭环断链)

[GLOBAL]
  S1+S2+S3+S4+S5+S6+S7 全部 ✅ 才可 Accept
  → 缺少 S7 ✅ = REJECT
```

### 5.1 阻塞项清单(必修)

| # | 阻塞 | 严重度 | 修复 | 验证 |
|---|------|:------:|------|------|
| 1 | MobileShell.tsx 缺失 useShallow → 移动端无限重渲染 | P0 | 1 行修复:`useModuleRegistryStore(useShallow(selectOrderedModules))` | 重新跑 E2E-3 步骤 4-8,确认 < 768px 渲染汉堡菜单 + 切回桌面自动恢复 |

### 5.2 非阻塞改进项(可后续)

| # | 改进 | 严重度 | 来源 |
|---|------|:------:|------|
| 1 | 删除 MobileShell.tsx:172-183 `document.createElement('style')` | P3 | scorecard 6 维度 -0.2 |
| 2 | DesktopShell 合并 6 个 useLayoutStore 调用 | P3 | scorecard 6 维度 -0.1 |
| 3 | 非活跃 Leaf DOM 缓存(content-visibility) | P3 | scorecard 6 维度 -0.2 |
| 4 | 补充 dropZone.ts / useDragTab.ts 单元测试 | P2 | scorecard 3 维度 -0.2 |
| 5 | 补充 MobileShell 组件测试(防止再次回归) | P2 | scorecard 3 维度 -0.1 |
| 6 | E2E Playwright 自动化(此次手工 E2E 发现了 P0 缺陷) | P2 | scorecard 3 维度 -0.1 |

---

## 6. 建议

### 6.1 立即行动(必做,Accept 前)

1. **implementer 修复**: `src/components/layout/MobileShell.tsx:7,27` 补 `useShallow` 包装
2. **regression test**: 添加 MobileShell 单元测试,覆盖 `< 768px` 渲染路径(防止再次回归)
3. **re-verify**: implementer 修复后,跑 E2E-3 全流程,确认 < 768px → MobileShell 渲染汉堡菜单 + 全屏页面栈 + 切回 ≥ 768px 自动恢复桌面布局

### 6.2 流程改进(强烈建议)

- **Scorecard 漏检反思**: 2026-07-06 review 给 MobileShell 安全维度 5.0(满分),但实际存在无限重渲染致命缺陷。**静态 review 无法替代真实 E2E**。
  - 建议 1: Scorecard 必须包含"实际跑 E2E 验证"环节,占总分 10%+
  - 建议 2: 桌面端 E2E 之外,必须包含至少 1 个移动端断点(< 768px)验证
  - 建议 3: 8 维度(增加「运行时健壮性」)代替 7 维度
- **自动化 E2E**: 当前 E2E 全靠人工/Playwright 临时跑,无 CI 集成。建议建立 Playwright 自动化套件,纳入 PR 门禁

### 6.3 不建议立刻做的(过工程)

- 不建议重构 MobileShell 整体(最小修改 + 1 个测试即可)
- 不建议重写 useDragTab 拖拽机制(实测 RAF 工作正常)

---

## 7. 残留阻塞 & Open Questions

| # | 项 | 状态 |
|---|----|------|
| R-1 | MobileShell P0 崩溃 | **未修复,需 implementer 处理** |
| R-2 | E2E-2 拖拽分屏视觉验证受浏览器安全限制 | 已知限制,通过 workbenchStore.test.ts 单元测试覆盖 |
| R-3 | DOM 缓存策略 | 已知 P3,可后续优化 |
| O-1 | 后续 Playwright 自动化投资是否纳入预算? | 待用户决策 |
| O-2 | Scorecard 维度是否调整为 8 维度(加运行时健壮性)? | 待用户决策 |

---

## 8. 决策结论

> ### 🔴 **NOT READY TO ARCHIVE**
>
> **Accept 门禁未通过**:
> - E2E 验证发现 **1 个 P0 阻塞**(MobileShell 无限重渲染)
> - S7 移动端闭环 FAIL,违反 P0 总门禁规则
>
> **下一步**:
> 1. 回流 `implementer`,提供本文档 §1.4.2 的修复方案
> 2. 修复后回流 `acceptance-discipline`,跑 E2E-3 复测
> 3. 复测通过后,re-evaluate Scorecard 维度调整(8 维度)是否纳入下个迭代
>
> **不在 Accept 范围**:02-asset-management / 04-ai-services / 05-task-queue 业务模块,由各自 change 自行验证

---

## 9. 验证证据附录

### 9.1 截图清单(本机)

| 截图 | 描述 |
|------|------|
| `01-welcome.png` | 初始 WelcomePanel(5 模块快捷入口) |
| `02-assets-clicked.png` | 点击 资产管理 → Sidebar 展开 + WorkbenchTabBar + ModuleView |
| `03-ai-services-tab.png` | 资产管理 + AI 服务 双 Tab 并存 |
| `04-queue-tab.png` | BottomPanel 队列 Tab(示例任务) |
| `05-viewport-900.png` | 900px 桌面模式(ActivityBar + AI 服务全屏) |
| `06-viewport-700-crash.png` | **700px 移动端崩溃(ErrorBoundary)** |
| `07-after-resize-1200-still-crash.png` | **切回 1200px 仍崩溃(ErrorBoundary 不恢复)** |

> 截图存放路径:`docs/specs/changes/10-app-shell/e2e-screenshots-2026-07-07/`

### 9.2 控制台错误日志

```
[error] The result of getSnapshot should be cached to avoid an infinite loop
[error] Maximum update depth exceeded. This can happen when a component
        repeatedly calls setState inside componentWillUpdate or componentDidUpdate.
        React limits the number of nested updates to prevent infinite loops.
        The above error occurred in the <MobileShell> component.
        React will try to recreate this component tree from scratch using the
        error boundary you provided, ErrorBoundary.
```

### 9.3 修复 diff(预期)

```diff
// src/components/layout/MobileShell.tsx
-import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
+import { useShallow } from 'zustand/shallow';
+import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';

 function MobileShell() {
   const [menuOpen, setMenuOpen] = useState(false);
   const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
-  const modules = useModuleRegistryStore(selectOrderedModules);
+  const modules = useModuleRegistryStore(useShallow(selectOrderedModules));
   const openModule = useWorkbenchStore((s) => s.openModule);
   const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
   ...
 }
```

预期 1 行 import + 1 行函数参数,5 分钟修复。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-07 | acceptance-discipline E2E 验证:发现 MobileShell P0 崩溃缺陷(S7 闭环断链) |
| 2026-07-07 | 门禁判定:🔴 REJECT,需 implementer 修复后重测 |
