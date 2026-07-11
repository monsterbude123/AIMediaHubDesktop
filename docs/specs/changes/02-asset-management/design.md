# Design: 02-asset-management + 03-default-asset-mount — 增量 UI/UX 修复（v4.1 对齐）

> **Change**: 02-asset-management + 03-default-asset-mount (ADDITIVE) | **阶段**: design | **日期**: 2026-07-10
> **状态**: 待 implementer 执行 | **策略**: 方案 B（平衡 — 改 5-7 组件对齐 v4.1，最小破坏既有架构）
> **输入**:
> - [proposal.md](./proposal.md)（10 Capabilities 权威）
> - [specs/c1-c10/](./specs/)（已 approved，不修改）
> - [contracts/](./contracts/)（已 approved，不修改；本文档 §4 引用）
> - [prototypes/v4.1/](./prototypes/)（12 原型 + UI-INTERACTION-TREE，权威设计意图）
> - [reports/spec-vs-prototype-alignment.md](./reports/spec-vs-prototype-alignment.md)（93% CONDITIONAL_PASS）
> - [standards/module-integration.md §7](../../../standards/module-integration.md)（响应式 + 紧凑 UI 权威）
> - [modules/01-asset-management.md](../../../modules/01-asset-management.md)（模块权威文档）
> - [03-default-asset-mount spec.md](../../03-default-asset-mount/spec.md)（03 增量）
> **产出**: design.md（本文件, DELTA ONLY）+ tasks.md + closure-checklist.md
> **不修改**: 任何已 approved 的 contracts/、specs/、prototypes/、schema.sql

---

## 0. DELTA ONLY 范围说明

> 本设计文档是 v4 原型完成后的 **UI/UX 增量修复**规划，不是架构重建。
> 架构上下文、领域模型、API 契约全部引用现有权威文档，本文档只描述**本变更的增量决策 D1–D8**。
> 后端 service、API、DDL 全部保持 approved 状态，零修改。

---

## 1. 文档影响清单

> 引用 [`doc-map-manager`](https://localhost) 查询确认（planner 内部使用，未走外部依赖）。

### 1.1 P0 模块文档（必须更新）

| 文档 | 增量说明 | 同步时机 |
|------|---------|:---:|
| [docs/modules/01-asset-management.md](../../../modules/01-asset-management.md) | 末尾追加章节"v4.1 增量 UI/UX 修复（2026-07-10）"，标注组件布局已对齐 §7 响应式 + 紧凑 UI 条款 | DOC SYNC #2 阶段 |
| [docs/specs/changes/02-asset-management/acceptance-scorecard-v4-prototype.md](./acceptance-scorecard-v4-prototype.md) | 追加"v4.1 → 实现"对照表 | Review 阶段 |
| [docs/specs/changes/03-default-asset-mount/.state-card.md](../../03-default-asset-mount/.state-card.md) | 标记 Phase 5 Plan + Closure-Define 完成 | 本任务 |
| [docs/specs/changes/02-asset-management/.state-card.md](./.state-card.md) | 标记 Phase 5 Plan + Closure-Define 完成 | 本任务 |

### 1.2 P0 prototypes/（保持 v4.1 不变 — 已是最新）

`prototypes/v4.1/` 全部 12 个原型 + 5 个 `_shared/` + UI-INTERACTION-TREE 已是权威设计意图，本次实现**仅消费**不修改。

### 1.3 P0 contracts/（保持 approved 不变 — 零修改）

`contracts/api-contracts.md` + `domain-models.md` + `events.md` + `validation.md` 全部 approved，本设计 §4 **引用**而不重写。03 增量见 `03-default-asset-mount/contracts/api-contracts-patch.md`。

### 1.4 P2 standards/（保持权威不变）

[standards/module-integration.md §7](../../../standards/module-integration.md) 是响应式 + 紧凑 UI 权威基线，本次实现**对齐** §7.1-7.6 而不修改标准。

---

## 2. 关键差异识别（D0 — 实施前必读）

> 通过 `grep -r "MountCard\|MountList\|MountDialog" src/` 全局扫描得出。

### 2.1 当前实现 vs v4.1 原型的核心差距

| # | 位置 | 当前实现 | v4.1 原型要求 | 用户截图证据 |
|:-:|------|---------|-------------|-------------|
| **D0.1** | [src/pages/AssetsPage.tsx:111-113](../../../pages/AssetsPage.tsx) | 顶部 `<div className="bg-card/30 ..."><MountList /></div>` — **大卡片网格** | 移除主区域顶部大卡片（[assets-module-view.md §2](../prototypes/assets-module-view.md)） | ✅ 用户截图显示 |
| **D0.2** | [src/shared/module-registry.tsx:33-42](../../../shared/module-registry.tsx) | `sidebarTabs[0]` 指向 `MountList`（大卡片） — 与主区域重复 | sidebarTabs 改用 `SidebarExplorer`（v4.1 紧凑 56px 列表） | — |
| **D0.3** | [src/modules/assets/AssetsModuleView.tsx](../../../modules/assets/AssetsModuleView.tsx) | 已存在但**未被 module-registry 注册** | 应作为 `assets` 模块主 component（替代 `AssetsPage`） | — |
| **D0.4** | [src/components/assets/AssetGrid.tsx:20](../../../components/assets/AssetGrid.tsx) | `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6` — 缺 sm 断点 | `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5`（[assets-module-view.md §3.4](../prototypes/assets-module-view.md)） | — |
| **D0.5** | [src/components/assets/AssetCard.tsx:167](../../../components/assets/AssetCard.tsx) | `h-40` 固定高度（非 1:1） + 无 hover overlay + 无 AIGC 徽标 | `aspect-square` + `bg-black/50 overlay` + 右上 `⭐AIGC` 徽标 | ✅ 卡片比例不规整 |
| **D0.6** | [src/modules/assets/AssetsModuleView.tsx:51-122](../../../modules/assets/AssetsModuleView.tsx) | 工具栏仅 search + sort + view + refresh | 工具栏需含 TypeDropdown / ScanButton / SelectionModeButton / URL 同步 8 param | ✅ 工具栏过宽 |
| **D0.7** | [src/modules/assets/SidebarExplorer.tsx:158-298](../../../modules/assets/SidebarExplorer.tsx) | 已有 56px 行高紧凑列表，但**未消费 `is_default` 字段** | 顶部 ⭐ 默认挂载点 + 6 种状态 + 删除按钮隐藏（[sidebar-explorer.md §2.2](../prototypes/sidebar-explorer.md) + [default-mount-states.md §2-7](../prototypes/default-mount-states.md)） | — |
| **D0.8** | 全部 | URL 同步 8 param 未实现（仅 viewMode 用 localStorage） | `?search=&file_type=&favorite_only=&sort_by=&sort_order=&mount_id=&view=&select=` 双向同步 | — |

### 2.2 实施关键发现

1. **`AssetsPage.tsx` 与 `AssetsModuleView.tsx` 是平行的两个主视图**：
   - `AssetsPage` = 当前 module-registry 实际注册的（包含大 MountList）
   - `AssetsModuleView` = v3 框架迁移后写的（无大 MountList，但未接入）
   - 决策：本次用 `AssetsModuleView` **完全替代** `AssetsPage` 作为 `assets.component`

2. **`SidebarExplorer.tsx` 已存在但未接入**：v4 原型（[sidebar-explorer.md](../prototypes/sidebar-explorer.md)）的紧凑列表实现，但 module-registry 的 `sidebarTabs` 仍指向 `MountList`（大卡片）

3. **`MountCard.tsx` 已支持 `is_default`**（line 75-79 + line 112）：通过 `mount.is_default` 字段隐藏删除按钮 + 显示「默认」badge。`MountItem`（在 `SidebarExplorer.tsx` 内嵌）**未消费**该字段 — 需在 MountItem 内增量添加

4. **`assetStore` 已支持多选 + viewMode**：[assetStore.ts](../../../shared/stores/assetStore.ts) 已实现 `selectionMode` / `selectedIds` / `filters` / `viewMode`，URL 同步仅需增量新增 `useUrlSearchParams` hook

5. **`useResponsive` 已存在**：[useResponsive.ts](../../../shared/hooks/useResponsive.ts) 通过 `matchMedia` 监听 md/tablet/mobile 三档断点，可直接消费

---

## 3. 架构决策（D1–D8）

### D1: 移除主区域顶部"存储目录管理"大卡片

**背景**: v4.1 原型 [assets-module-view.md §2](../prototypes/assets-module-view.md) 明确"主区域只显示 ModuleToolbar + GalleryArea，不含挂载管理"，但当前 `AssetsPage.tsx:111-113` 仍渲染 `<MountList />` 大卡片网格。用户截图直接显示该问题。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 硬删除 `<MountList />` 块 | ✅ | 5min | 🟡 用户找不到挂载点管理入口 |
| B | 移除主区域大卡片 + Sidebar 资源 Tab 用 `SidebarExplorer` 紧凑列表 | ✅ | 30min | 🟢 完美对齐 v4.1 |
| C | 移到独立 Settings 页面 | ✅ | 2h | 🔴 增加路由 + 跳转路径 |

**决策**: **B**（v4.1 原型已确定 + 用户截图已指明方向）

**实施**:
- `src/pages/AssetsPage.tsx` 移除顶部 `<MountList />` 块（line 110-114）
- `src/shared/module-registry.tsx` 改 `assets.component = React.lazy(() => import('@/modules/assets/AssetsModuleView'))`
- `src/shared/module-registry.tsx` 改 `sidebarTabs[0].component = React.lazy(() => import('@/modules/assets/SidebarExplorer'))`
- `src/pages/AssetsPage.tsx` 标注 `// @deprecated: 已被 AssetsModuleView 替代 — 2026-07-10 v4.1 修复`（保留作为 fallback 不删除，避免破坏路由）

**契约一致**: ✅ 不影响后端 API，挂载点管理 GET/POST/DELETE 全部保持 approved。

**后果**:
- ✅ 主区域顶部干净，仅有 ModuleToolbar + Gallery
- ✅ 挂载点管理集中在 Sidebar 资源 Tab（v4.1 紧凑 56px 列表）
- 🟡 旧 `AssetsPage` 路由 `/assets` 暂保留（fallback），未来可移除

---

### D2: Sidebar 资源 Tab 切换为 v4.1 紧凑列表（56px/项 + 默认挂载点 ⭐ 顶部）

**背景**: v4.1 原型 [sidebar-explorer.md §2](../prototypes/sidebar-explorer.md) 要求 Sidebar 资源 Tab 用 56px 行高紧凑列表 + 6 种状态（已扫描/扫描中/已暂停/错误/未扫描/默认）+ 列表顶部 ⭐ 默认挂载点（[03 spec §Scenario 4](../../03-default-asset-mount/spec.md)）。当前 `SidebarExplorer.tsx` 已实现 56px 行高但未消费 `is_default` 字段，且 `module-registry.tsx` 仍指向 `MountList`（大卡片）。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 重写整个 SidebarExplorer | ✅ | 2h | 🟡 破坏现有 MountItem 状态机 |
| B | 现有 SidebarExplorer **增量添加** ⭐ badge + 6 状态 + is_default 排序 | ✅ | 30min | 🟢 最小变更 |
| C | 替换为新组件 | ✅ | 3h | 🔴 全量重写 |

**决策**: **B**（最小破坏 v4.1 已实现的对齐）

**实施**:
- `src/modules/assets/SidebarExplorer.tsx` MountItem 增加 `is_default` 字段消费：
  - `if (vm.mount.is_default) <Star /> + 「默认」badge`
  - `is_default=true` 时隐藏「🗑 删除」按钮
- `viewModels` 排序：`is_default DESC, created_at ASC`
- `module-registry.tsx` 改 `sidebarTabs[0].component` 指向 `SidebarExplorer`

**契约一致**: ✅ `is_default` 字段已在 [domain-models.md §4.3](../../contracts/domain-models.md) 定义，API 已在 [03 spec §API Contract](../../03-default-asset-mount/spec.md) 增量定义。

**不变量 (INV-3)**: 满足 [03 spec §I2](../../03-default-asset-mount/spec.md) — `is_default=true ⇒ DELETE 必返回 403`，前端隐藏按钮为第一道防线。

**后果**:
- ✅ 紧凑 56px 行高（满足 §7.2 紧凑模式）
- ✅ 默认挂载点 ⭐ 顶部 + 删除按钮隐藏
- ✅ 6 种状态显式表达

---

### D3: AssetCard 1:1 比例 + hover overlay + AIGC 徽标

**背景**: v4.1 原型 [assets-module-view.md §3.1-3.3](../prototypes/assets-module-view.md) 要求 `aspect-square` 缩略图 + `bg-black/50` hover overlay（4 个图标按钮：⭐ 收藏 / ⓘ 详情 / 🗑 删除 / 📋 复制路径）+ 右上 `⭐AIGC` 徽标（10px 字号，primary/20 背景）。当前 `AssetCard.tsx:167` 用 `h-40` 固定高度，无 overlay，无 AIGC 徽标 — 用户截图显示卡片比例不规整。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 完全重写 AssetCard | ✅ | 2h | 🟡 破坏列表视图 |
| B | 现有 AssetCard **增量修改** 缩略图区为 `aspect-square` + overlay + AIGC 徽标 | ✅ | 1h | 🟢 保留列表视图 |
| C | 用 shadcn Card 重构 | ✅ | 3h | 🔴 引入新依赖 |

**决策**: **B**（最小破坏既有 grid/list 双视图）

**实施**:
- `src/components/assets/AssetCard.tsx:167` `h-40` → `aspect-square overflow-hidden bg-muted`
- 在缩略图区增加 hover overlay（`<div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200">`）+ 4 个图标按钮（⭐/ⓘ/🗑/📋）
- 右上角增加 AIGC 徽标（`<div className="absolute top-2 right-2 px-1.5 py-0.5 text-[10px] bg-primary/20 text-primary rounded">AIGC</div>`）— 仅当 `asset.technical_meta?.source_tool` 存在时显示
- 列表视图（viewMode === 'list'）保持不变（40px 行高已满足 §7.2）

**契约一致**: ✅ 不修改 `AssetSummary` 字段，仅消费 `technical_meta` 推断 AIGC 标志。

**不变量 (INV-2)**: 满足 §7.2 卡片内边距 ≤ 12px + 1:1 比例。

**后果**:
- ✅ 1:1 卡片，比例规整
- ✅ hover 显示 4 个操作按钮（不需右键）
- ✅ AIGC 资产视觉上明显区分

---

### D4: AssetGrid 响应式 5/4/3/2 列对齐 §7.1

**背景**: v4.1 原型 [assets-module-view.md §3.4](../prototypes/assets-module-view.md) 要求 `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5`（**v4 修正 v3 的 xl:6**，对齐 §7 紧凑）。当前 `AssetGrid.tsx:20` 用 `grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6` — 缺 sm 断点 + xl 6 列过宽。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 自定义 `useWindowSize` 监听 + 动态列数 | ✅ | 1h | 🟡 重复 useResponsive 功能 |
| B | Tailwind 响应式类（`sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5`）+ 消费 `useResponsive` | ✅ | 20min | 🟢 框架预留 |
| C | 用 grid-template-columns + CSS Container Queries | ✅ | 2h | 🔴 引入新 CSS 范式 |

**决策**: **B**（用框架已预留的 `useResponsive` + Tailwind 响应式类）

**实施**:
- `src/components/assets/AssetGrid.tsx:26` 改 className 为 `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-5 gap-4`
- 引入 `import { useResponsive } from '@/shared/hooks/useResponsive'`（已存在）
- 在 `useResponsive` 返回 `isMobile` / `isTablet` 时可选调整列数（仅 md+ 强制 5/4/3/2 即可，Tauri 主路径走 md+）

**契约一致**: ✅ 完全纯样式变更，零后端契约。

**不变量**: 满足 [§7.1 三档断点定义](../../../standards/module-integration.md) — md+ ≥ 1024px 标准模式。

**后果**:
- ✅ 1280×800 主流分辨率下 5 列（紧凑）
- ✅ 1024-1279 4 列（不拥挤）
- ✅ 平板 sm 3 列 / 移动 xs 2 列

---

### D5: URL 同步 8 param（C8 实现）

**背景**: v4.1 原型 [assets-module-view.md §3.5](../prototypes/assets-module-view.md) 要求 8 个 query param 双向同步（`search` / `file_type` / `favorite_only` / `sort_by` / `sort_order` / `mount_id` / `view` / `select`）。当前仅 `viewMode` 用 localStorage，其余筛选状态丢失（刷新后回到默认）。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 引入 react-router URL search params | ✅ | 1h | 🟡 项目无 react-router 依赖历史 |
| B | 自定义 `useUrlSearchParams` hook（pushState/popstate + debounce 300ms） | ✅ | 1.5h | 🟢 最小依赖 |
| C | 不实现 URL 同步，仅 localStorage | ✅ | 10min | 🔴 不满足 v4.1 原型 |

**决策**: **B**（项目无 react-router 依赖，自实现最轻量）

**实施**:
- 新建 `src/shared/hooks/useUrlSearchParams.ts`：
  - 启动时从 `window.location.search` 读取 8 param → 同步到 `useAssetStore`
  - `useAssetStore` 变更时 debounce 300ms → 调用 `history.replaceState` 写回
  - 监听 `popstate` 事件 → 重新读取 URL → 更新 store
- `src/modules/assets/AssetsModuleView.tsx` 顶层调用 `useUrlSearchParams()`

**契约一致**: ✅ 完全客户端 state 序列化，零后端契约变更。

**不变量 (INV-3)**: 满足 §7.6 — 任何断点切换不丢失状态。

**后果**:
- ✅ 刷新页面保持筛选状态
- ✅ 浏览器前进/后退支持筛选恢复
- ✅ 可分享带筛选的 URL

---

### D6: 默认挂载点 ⭐ 徽标 + 删除按钮隐藏（03 增量同步）

**背景**: 03 spec [§Scenario 4](../../03-default-asset-mount/spec.md) 要求 `MountCard` 显式渲染「🏠 默认」badge + 永远不渲染删除按钮。`MountCard.tsx:75-79, 112` 已实现 `is_default` 消费 + 隐藏删除按钮；但 `SidebarExplorer.tsx:158-298` 的 `MountItem`（v4.1 紧凑列表版本）**未消费** `is_default` 字段。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 后端新增 `is_default` 字段 + 前端显示（已存在） | ✅ | 0min | — |
| B | 前端单独硬编码（不读后端字段） | ✅ | 0min | 🔴 与后端不一致 |
| C | 新增 `GET /default-mount` 端点 | ❌ | 2h | 🔴 破坏契约 |

**决策**: **A**（[domain-models.md §4.3](../../contracts/domain-models.md) 已定义 `is_default?` 字段，[03 spec §API Contract](../../03-default-asset-mount/spec.md) 已增量定义 GET 响应包含 `is_default`）

**实施**: 复用 D2 中的实施（SidebarExplorer MountItem 增量消费 is_default）

**契约一致**: ✅ 零新增 API，零新增字段。

**不变量 (INV-3)**: 满足 [03 spec §I2](../../03-default-asset-mount/spec.md) — 前端 + 后端双重保护。

**后果**:
- ✅ 默认挂载点永远在列表顶部
- ✅ 默认挂载点永不渲染删除按钮
- ✅ 后端 403 兜底

---

### D7: useResponsive hook 集成

**背景**: v4.1 原型 [responsive-breakpoints.md §6.1](../prototypes/responsive-breakpoints.md) 要求所有模块消费 `useResponsive()` hook，[standards/module-integration.md §7.4](../../../standards/module-integration.md) 明确"模块**禁止**自行处理窗口大小变化"。当前 `AssetsModuleView.tsx` 未调用 `useResponsive`。

**备选方案**:

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| A | 消费 `useResponsive`（已存在） | ✅ | 5min | — |
| B | 自实现 `useWindowSize` | ✅ | 30min | 🔴 重复造轮子 |

**决策**: **A**（直接消费 `useResponsive`）

**实施**:
- `src/modules/assets/AssetsModuleView.tsx` 顶层调用 `useResponsive()`
- `src/modules/assets/SidebarExplorer.tsx` 顶层调用 `useResponsive()`（xs 时隐藏侧栏）

**契约一致**: ✅ 纯客户端 hook 调用，零契约变更。

**后果**:
- ✅ 符合 §7.4 强制要求
- ✅ 跨断点切换行为由框架统一管理

---

### D8: 测试覆盖与 TDD 红绿循环

**背景**: [fullstack4TraeV7 严格模式](https://localhost) 强制 TDD 🔴RED → 🟢GREEN。每个 UI 组件修改必须先写失败测试（vitest + @testing-library/react）。

**决策**: 每个 D1-D7 修改任务均配套 🔴RED 测试任务（详见 tasks.md §1-§8）

**测试策略**:
- 组件层：vitest + @testing-library/react（已存在 [vitest 配置](https://localhost)）
- 不依赖真后端：所有 API 调用 mock（[src/shared/api-client.ts](https://localhost) mock）
- 集成测试：Playwright（已存在 [playwright 配置](https://localhost)）+ 视觉回归
- 覆盖目标：D1-D7 每个决策至少 1 个 🔴RED → 🟢GREEN 测试

**测试文件**（增量新增/修改）:
- `src/modules/assets/__tests__/AssetsModuleView.test.tsx`（新增）
- `src/modules/assets/__tests__/SidebarExplorer.test.tsx`（新增）
- `src/components/assets/__tests__/AssetCard.test.tsx`（修改）
- `src/components/assets/__tests__/AssetGrid.test.tsx`（修改）
- `src/shared/hooks/__tests__/useUrlSearchParams.test.ts`（新增）

---

## 4. 整体方案对比

| 维度 | 方案 A: 保守 | **方案 B: 平衡（推荐）** | 方案 C: 激进 |
|------|-------------|----------------------|------------|
| 改动组件数 | 2-3（仅 AssetCard + ModuleToolbar） | **5-7**（D1-D7 全部） | 18（全部资产组件重写） |
| 实施时间 | 1-2 天 | **3-5 天** | 7-10 天 |
| 风险等级 | LOW | **MEDIUM** | HIGH |
| 契约一致性 | ✅ | **✅** | ✅ |
| 用户体验提升 | 30%（仅卡片视觉） | **100%**（完整 v4.1 对齐） | 100% |
| 回归风险 | LOW | **MEDIUM**（需回归所有资产测试） | HIGH |
| 03 增量同步 | ❌ 不包含 | **✅ D6 同步** | ✅ |
| 原型 v4.1 覆盖率 | 50% | **95%** | 100% |

**推荐方案 B**（平衡，最小破坏 v4.1 已通过的对齐，3-5 天内可交付）

---

## 5. 架构设计

### 5.1 模块结构（增量 ADDITIVE）

> 仅列出本变更涉及的修改/新增文件，不重述完整模块结构。

```
src/
├── pages/
│   └── AssetsPage.tsx                    [修改] 移除顶部 <MountList /> 块 + 标注 @deprecated
├── shared/
│   ├── module-registry.tsx                [修改] 改 component 指向 AssetsModuleView + sidebarTabs 指向 SidebarExplorer
│   └── hooks/
│       ├── useUrlSearchParams.ts          [新增] URL 8 param 同步 hook
│       └── __tests__/
│           └── useUrlSearchParams.test.ts [新增] URL 同步单元测试
├── modules/assets/
│   ├── AssetsModuleView.tsx                [修改] 集成 useUrlSearchParams + useResponsive
│   ├── SidebarExplorer.tsx                 [修改] MountItem 消费 is_default + 排序 + 6 状态
│   └── __tests__/
│       ├── AssetsModuleView.test.tsx       [新增] 组件集成测试
│       └── SidebarExplorer.test.tsx        [新增] 默认挂载点 + 6 状态测试
└── components/assets/
    ├── AssetCard.tsx                       [修改] aspect-square + hover overlay + AIGC 徽标
    ├── AssetGrid.tsx                       [修改] 响应式 5/4/3/2 列
    ├── AssetToolbar.tsx                    [微调] 高度对齐 h-10
    └── __tests__/
        ├── AssetCard.test.tsx              [修改] 1:1 + overlay + AIGC 徽标测试
        └── AssetGrid.test.tsx              [修改] 响应式断点测试

docs/
└── specs/changes/02-asset-management/
    ├── design.md                           [本文件 — 增量设计]
    ├── tasks.md                            [增量任务清单]
    └── closure-checklist.md                [P0 闭环链]
```

### 5.2 数据流（增量）

```
┌─────────────────────────────────────────────────────────────┐
│ Workbench 框架（10-app-shell 提供）                          │
│  → ActivityBar 点击 [📦 资产管理]                              │
│  → 渲染 AssetsModuleView（assets.component）                  │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│ AssetsModuleView（嵌入 WorkbenchArea）                       │
│  → useResponsive() → breakpoint 消费                         │
│  → useUrlSearchParams() → URL ↔ useAssetStore 双向同步         │
│  → useAssetStore(filters) → 8 param 状态                     │
└──────────┬───────────────────────────────────┬──────────────┘
           │                                   │
           ▼                                   ▼
┌─────────────────────┐            ┌────────────────────────────┐
│ ModuleToolbar       │            │ GalleryArea                │
│ - SearchInput       │            │ - AssetGrid (1:1 卡片)     │
│ - TypeDropdown      │            │   - aspect-square          │
│ - SortDropdown      │            │   - hover overlay          │
│ - ViewToggle        │            │   - AIGC 徽标              │
│ - ScanButton        │            │ - AssetList (列表)         │
│ - RefreshButton     │            │ - EmptyState (9 种)         │
│ - SelectionButton   │            │ - LoadingSkeleton          │
└─────────────────────┘            │ - ErrorState               │
                                    │ - BatchToolbar (底部)      │
                                    │ - Lightbox (z-100)         │
                                    └────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ Sidebar 资源 Tab（sidebarTabs[0] = SidebarExplorer）          │
│  → useQuery(['storage-mounts']) → GET /storage-mounts       │
│  → MountItem[] (56px 行高)                                   │
│    - ⭐ 默认挂载点 (is_default=true) 顶部                     │
│    - 6 状态 (idle/scanning/paused/error/error-acc/未扫描)     │
│    - 删除按钮仅 is_default=false 渲染                        │
└─────────────────────────────────────────────────────────────┘
```

### 5.3 接口契约（**引用，不重写**）

涉及接口（已在 [contracts/api-contracts.md](../../contracts/api-contracts.md) approved）：

| 端点 | 用途 | 契约引用 |
|------|------|---------|
| `GET /api/v1/storage-mounts` | 挂载点列表（含 is_default） | [api-contracts.md §3.2](../../contracts/api-contracts.md) + [03 spec §API Contract](../../03-default-asset-mount/spec.md) |
| `POST /api/v1/storage-mounts` | 创建挂载点 | [api-contracts.md §3.1](../../contracts/api-contracts.md) |
| `DELETE /api/v1/storage-mounts/:id` | 删除挂载点（is_default=true → 403） | [api-contracts.md §3.5](../../contracts/api-contracts.md) + [03 spec §I2](../../03-default-asset-mount/spec.md) |
| `POST /api/v1/storage-mounts/:id/scan` | 触发扫描 | [api-contracts.md §3.6](../../contracts/api-contracts.md) |
| `POST /api/v1/storage-mounts/:id/scan/stop` | 停止扫描 | [api-contracts.md §3.7](../../contracts/api-contracts.md) |
| `GET /api/v1/assets` | 资产列表（含 sort_by/file_type/search/favorite_only/mount_id） | [api-contracts.md §2.1](../../contracts/api-contracts.md) |
| `PATCH /api/v1/assets/:id/favorite` | 切换收藏 | [api-contracts.md §2.4](../../contracts/api-contracts.md) |
| `POST /api/v1/assets/batch` | 批量删除 | [api-contracts.md §2.6](../../contracts/api-contracts.md) |

### 5.4 领域模型（**引用，不重写**）

涉及模型（已在 [contracts/domain-models.md](../../contracts/domain-models.md) approved）：

| 模型 | 用途 | 契约引用 |
|------|------|---------|
| `StorageMountDetail` | 挂载点详情（含 `is_default?: boolean` 03 增量） | [domain-models.md §4.3](../../contracts/domain-models.md) |
| `AssetSummary` | 资产列表项（含 `is_favorite`, `technical_meta`） | [domain-models.md §2.4](../../contracts/domain-models.md) |
| `AssetDetail` | 资产详情（含 `aigc_meta`） | [domain-models.md §2.4](../../contracts/domain-models.md) |
| `SortBy` / `SortOrder` | 排序字段与方向 | [domain-models.md §2.4](../../contracts/domain-models.md) |

### 5.5 不变量约束（必须遵守）

| ID | 约束 | 来源 |
|----|------|------|
| **INV-1** | `is_default=true` 的挂载点不能删除（前端不渲染删除按钮 + 后端 403 双保护） | [03 spec §I2](../../03-default-asset-mount/spec.md) |
| **INV-2** | AssetGrid 卡片 1:1 比例必须遵守 §7.2 紧凑模式 | [standards/module-integration.md §7.2](../../../standards/module-integration.md) |
| **INV-3** | 工具栏按钮 ≥ 32px (md+) / 44px (sm/xs) | [standards/module-integration.md §7.5](../../../standards/module-integration.md) |
| **INV-4** | 列表行高 ≤ 40px（资产列表/任务列表/标签列表） | [standards/module-integration.md §7.2](../../../standards/module-integration.md) |
| **INV-5** | 模块禁止自行处理窗口大小变化 → 必须通过 `useResponsive()` hook 消费断点 | [standards/module-integration.md §7.4](../../../standards/module-integration.md) |
| **INV-6** | URL 同步 8 param 双向（pushState + popstate + debounce 300ms） | [assets-module-view.md §3.5](../prototypes/assets-module-view.md) |

---

## 6. 迁移计划（按 M1-M7 顺序回滚安全）

> 每步 M1-M7 独立可发布、独立可回滚（`git revert`），符合 V7 增量交付原则。

| 步骤 | 内容 | 涉及文件 | 关联决策 | 风险 | 回滚 |
|------|------|---------|---------|:---:|------|
| **M1** | SidebarExplorer MountItem 增量消费 `is_default` + 6 状态 + 排序 | `src/modules/assets/SidebarExplorer.tsx` | D2, D6 | LOW | git revert |
| **M2** | AssetsPage 移除顶部大卡片 + module-registry 改用 AssetsModuleView | `src/pages/AssetsPage.tsx`, `src/shared/module-registry.tsx` | D1 | MEDIUM | git revert + 恢复 registry |
| **M3** | AssetCard 1:1 卡片 + hover overlay + AIGC 徽标 | `src/components/assets/AssetCard.tsx` | D3 | LOW | git revert |
| **M4** | AssetGrid 响应式 5/4/3/2 列 + useResponsive 集成 | `src/components/assets/AssetGrid.tsx`, `src/modules/assets/AssetsModuleView.tsx` | D4, D7 | LOW | git revert |
| **M5** | URL 同步 8 param（useUrlSearchParams hook + 集成） | `src/shared/hooks/useUrlSearchParams.ts` (新增), `src/modules/assets/AssetsModuleView.tsx` | D5 | MEDIUM | git revert + 移除 hook |
| **M6** | ModuleToolbar 紧凑 32×32 + TypeDropdown / ScanButton / SelectionModeButton | `src/modules/assets/AssetsModuleView.tsx` | D1 | LOW | git revert |
| **M7** | 测试覆盖 + TDD 红绿循环（vitest + Playwright 视觉回归） | `__tests__/*.test.tsx` 全集 | D8 | LOW | git revert（仅测试） |

**迁移顺序原则**: M1 → M2 → M3 → M4 → M5 → M6 → M7，每步完成后跑 `pnpm tsc && pnpm vitest run` 验证。

---

## 7. 风险矩阵

| # | 风险 | 影响 | 概率 | 缓解策略 |
|:-:|------|:---:|:---:|---------|
| R1 | M2 移除大卡片后用户找不到挂载点管理入口 | 中 | 中 | Sidebar 资源 Tab 顶部有「+ 添加资产目录」按钮（[sidebar-explorer.md §2](../prototypes/sidebar-explorer.md)） |
| R2 | M3 1:1 卡片缩略图不规整（异形图） | 低 | 中 | 用 `aspect-square + object-cover` 保证比例，异形图裁剪中心 |
| R3 | M5 URL 同步导致浏览体验中断（前进/后退频繁触发 refetch） | 中 | 低 | debounce 300ms + `history.replaceState`（不污染 history stack） |
| R4 | M4 响应式断点 1024px 边界行为不一致 | 低 | 中 | 消费框架 `useResponsive` 而非自实现（[§7.4](../../../standards/module-integration.md)） |
| R5 | M1 默认挂载点 ⭐ 顶部排序与后端返回顺序冲突 | 中 | 低 | 前端排序 `is_default DESC, created_at ASC` 覆盖后端顺序 |
| R6 | M6 TypeDropdown 改多选后与单选 file_type API 不匹配 | 中 | 中 | file_type API 已支持逗号分隔（[api-contracts.md §2.1](../../contracts/api-contracts.md)） |
| R7 | D8 测试覆盖不足导致回归 bug | 高 | 中 | 每个 D1-D7 决策至少 1 个 🔴RED 测试 + 1 个集成测试 |

---

## 8. 与 03-default-asset-mount 同步

| 03 spec 项 | 02 实施 | 状态 |
|-----------|---------|:---:|
| [§Scenario 1 自动创建默认挂载点](../../03-default-asset-mount/spec.md) | 后端 migration 012 + init_default_mount()（**后端，不在本任务范围**） | ⏸️ 已 approved，本任务不修改 |
| [§Scenario 4 前端 UI 隐藏删除按钮](../../03-default-asset-mount/spec.md) | D2 + D6 实施 SidebarExplorer MountItem 隐藏删除按钮 | ✅ 覆盖 |
| [§I1 is_default 不可修改](../../03-default-asset-mount/spec.md) | 后端 handler 强制 is_default=0（**后端，不在本任务范围**） | ⏸️ 已 approved，本任务不修改 |
| [§I2 DELETE 返回 403](../../03-default-asset-mount/spec.md) | 后端 handler 返回 403（**后端，不在本任务范围**） | ⏸️ 已 approved，本任务不修改 |
| [§I3 base_path 唯一性](../../03-default-asset-mount/spec.md) | 后端 INSERT OR IGNORE（**后端，不在本任务范围**） | ⏸️ 已 approved，本任务不修改 |

**结论**: 03 增量的所有前端 UI 部分（badge + 隐藏删除按钮 + 排序）已由 D2 + D6 覆盖；后端部分（migration + handler + 403）保持已 approved 不变。

---

## 9. 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-10 | 初始 v1 — 增量 UI/UX 修复 Plan（D1-D8 + M1-M7 + 风险矩阵 + 03 同步） | planner |

---

## 10. 关联文档

- [proposal.md](./proposal.md) — 10 Capabilities 权威
- [specs/c1-c10/](./specs/) — 已 approved spec（不修改）
- [contracts/](./contracts/) — 已 approved 契约（不修改）
- [prototypes/v4.1/](./prototypes/) — v4.1 原型 12 + 5 _shared/ + UI-INTERACTION-TREE（仅消费）
- [reports/spec-vs-prototype-alignment.md](./reports/spec-vs-prototype-alignment.md) — 93% CONDITIONAL_PASS
- [standards/module-integration.md §7](../../../standards/module-integration.md) — 响应式 + 紧凑 UI 权威
- [modules/01-asset-management.md](../../../modules/01-asset-management.md) — 模块权威文档
- [03-default-asset-mount spec.md](../../03-default-asset-mount/spec.md) — 03 增量
- [tasks.md](./tasks.md) — 任务清单（本变更）
- [closure-checklist.md](./closure-checklist.md) — 闭环链（本变更）
