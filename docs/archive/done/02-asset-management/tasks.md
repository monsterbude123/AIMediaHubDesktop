# Tasks: 02-asset-management + 03-default-asset-mount — 增量 UI/UX 修复（v4.1 对齐）

> **Change**: 02-asset-management + 03-default-asset-mount (ADDITIVE) | **阶段**: design → implement | **日期**: 2026-07-10
> **策略**: 方案 B（平衡）— M1 → M2 → M3 → M4 → M5 → M6 → M7 顺序执行
> **契约**: [api-contracts.md](./contracts/api-contracts.md) · [domain-models.md](./contracts/domain-models.md) · [03 spec API Contract](../../03-default-asset-mount/spec.md)
> **原型**: [assets-module-view.md](./prototypes/assets-module-view.md) · [sidebar-explorer.md](./prototypes/sidebar-explorer.md) · [default-mount-states.md](./prototypes/default-mount-states.md)
> **设计**: [design.md](./design.md) — D1-D8 决策 + M1-M7 迁移计划
> **总估时**: 3-5 天（24 个主任务 + 8 个 🔴RED 测试任务 = 32 tasks）
> **依赖**: contracts/ approved ✅ + prototypes v4.1 approved ✅ + useResponsive 已存在 ✅ + assetStore 已存在 ✅

---

## 📋 任务索引（按 M1-M7 分组）

| 组 | 任务数 | 时间 | 涉及决策 | 优先级 |
|----|------:|-----:|---------|:---:|
| **§1 Sidebar 资源 Tab 优化** (M1) | 4 | 2h | D2, D6 | P0 |
| **§2 主区域大卡片移除** (M2) | 4 | 1.5h | D1 | P0 |
| **§3 AssetCard 1:1 + overlay + AIGC** (M3) | 5 | 2.5h | D3 | P0 |
| **§4 AssetGrid 响应式** (M4) | 3 | 1.5h | D4, D7 | P0 |
| **§5 URL 同步 8 param** (M5) | 3 | 2.5h | D5 | P1 |
| **§6 ModuleToolbar 紧凑** (M6) | 4 | 2h | D1 | P1 |
| **§7 03 default mount 集成** | 2 | 1h | D6 | P0 |
| **§8 视觉验证 + DOC SYNC** | 4 | 1.5h | D8 | P0 |
| **总计** | **29** | **~14.5h** | D1-D8 | — |

---

## §1 Sidebar 资源 Tab 优化（M1, 关联 D2/D6）

> 涉及原型: [sidebar-explorer.md §2.2](./prototypes/sidebar-explorer.md) + [default-mount-states.md §2-7](./prototypes/default-mount-states.md)
> 契约: [domain-models.md §4.3](./contracts/domain-models.md) `is_default?: boolean` + [03 spec §Scenario 4](../../03-default-asset-mount/spec.md)

- [ ] **1.1** T1.1: SidebarExplorer.tsx MountItem 顶部默认挂载点 ⭐ 徽标 + 列表最顶部（前端先行）（30min，关联原型: sidebar-explorer §2.2）
  - 字段: `vm.mount.is_default`
  - 排序: `is_default DESC, created_at ASC`
  - 验收: 打开 Sidebar 资源 Tab → 默认挂载点显示在第一行 + ⭐ 图标 + 「默认」badge
- [ ] **1.2** T1.2: MountItem 状态扩展（idle/scanning/paused/error/error-acc/未扫描）（45min，关联原型: sidebar-explorer §2.2）
  - 现状: 仅 4 状态（idle/scanning/paused/error）
  - 增量: 加 `error-acc`（错误累积）+ `未扫描`（last_scanned_at 为 null）
  - 验收: 6 种状态各自有 label + 颜色
- [ ] **1.3** T1.3: is_default=true 挂载点删除按钮隐藏 + tooltip（20min，关联原型: default-mount-states §2）
  - 现状: MountItem 操作按钮组无 is_default 条件渲染
  - 验收: is_default=true 时操作按钮组不含 🗑，其他状态正常显示
- [ ] **1.4** T1.4: 🔴RED → 🟢GREEN: SidebarExplorer 单元测试（默认挂载点 ⭐ 顶部 + 6 状态 + 隐藏删除按钮）（1h，关联原型: sidebar-explorer §2.2 + default-mount-states §2-7）
  - 文件: `src/modules/assets/__tests__/SidebarExplorer.test.tsx`（新增）
  - 覆盖: 3 个 BDD 场景（默认挂载点顶部排序 / 6 状态 label 正确 / is_default 隐藏删除按钮）

---

## §2 主区域大卡片移除（M2, 关联 D1）

> 涉及原型: [assets-module-view.md §2](./prototypes/assets-module-view.md)
> 契约: 零契约变更（纯 UI 改造）

- [ ] **2.1** T2.1: grep 找 MountCard/MountList 所有引用位置（10min，**用户驱动**）
  - 命令: `grep -r "MountCard\|MountList\|MountDialog" src/`
  - 产出: 引用位置清单（已确认 AssetsPage + module-registry 是主要位置）
- [ ] **2.2** T2.2: 移除 AssetsPage 顶部 MountList 引用（20min，关联原型: assets-module-view §2）
  - 文件: `src/pages/AssetsPage.tsx:110-114` 删除 `<div className="bg-card/30..."><MountList /></div>`
  - 标注: `// @deprecated: 已被 AssetsModuleView 替代 — 2026-07-10 v4.1 修复`
  - 验收: AssetsPage 不再导入 MountList
- [ ] **2.3** T2.3: 改 module-registry.tsx 主 component 指向 AssetsModuleView（15min）
  - 文件: `src/shared/module-registry.tsx:32` 改 `component: React.lazy(() => import('@/pages/AssetsPage'))` → `component: React.lazy(() => import('@/modules/assets/AssetsModuleView'))`
  - 文件: `src/shared/module-registry.tsx:38-40` 改 `sidebarTabs[0].component` 指向 `SidebarExplorer`（替换 MountList）
  - 验收: 启动应用 → 资产管理 Tab 渲染 AssetsModuleView + Sidebar 资源 Tab 渲染 SidebarExplorer
- [ ] **2.4** T2.4: 🔴RED → 🟢GREEN: 验证"挂载点管理只在 Sidebar 资源 Tab"测试（30min，关联原型: assets-module-view §2）
  - 文件: `src/modules/assets/__tests__/AssetsModuleView.test.tsx`（新增）
  - 覆盖: BDD 场景（主区域无 MountList 渲染 + Sidebar 资源 Tab 渲染 SidebarExplorer）

---

## §3 AssetCard 1:1 + overlay + AIGC 徽标（M3, 关联 D3）

> 涉及原型: [assets-module-view.md §3.1-3.3](./prototypes/assets-module-view.md)
> 契约: 零契约变更（仅消费 `technical_meta.source_tool`）

- [ ] **3.1** T3.1: AssetCard.tsx 网格视图缩略图区改 aspect-square + object-cover（30min，关联原型: assets-module-view §3.1）
  - 文件: `src/components/assets/AssetCard.tsx:167` `h-40` → `aspect-square overflow-hidden bg-muted`
  - 验收: 网格卡片缩略图始终 1:1 比例
- [ ] **3.2** T3.2: AssetCard.tsx 网格视图加 hover overlay (4 个图标按钮: ⭐/ⓘ/🗑/📋)（45min，关联原型: assets-module-view §3.2）
  - 实现: `<div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200">` + 4 个图标按钮（hover 时 fade-in 200ms）
  - 验收: 鼠标 hover 卡片 → overlay 淡入 → 4 按钮可见
- [ ] **3.3** T3.3: AssetCard.tsx 网格视图加 AIGC 徽标（30min，关联原型: assets-module-view §3.1）
  - 实现: 右上 `<div className="absolute top-2 right-2 px-1.5 py-0.5 text-[10px] bg-primary/20 text-primary rounded">AIGC</div>` — 仅 `asset.technical_meta?.source_tool` 存在时显示
  - 验收: AIGC 资产右上角显示徽标；普通资产不显示
- [ ] **3.4** T3.4: AssetCard.tsx 文件名 truncate + 类型大小 text-xs 确认（15min，关联原型: assets-module-view §3.3 卡片样式令牌）
  - 现状: 已有 `truncate` + `text-sm`（[AssetCard.tsx:201](../../../components/assets/AssetCard.tsx)）
  - 验收: 仅确认无回归
- [ ] **3.5** T3.5: 🔴RED → 🟢GREEN: AssetCard 单元测试（1:1 + overlay + AIGC 徽标）（1h，关联原型: assets-module-view §3.1-3.3）
  - 文件: `src/components/assets/__tests__/AssetCard.test.tsx`（修改）
  - 覆盖: 3 个 BDD 场景（卡片 1:1 比例 / hover 显示 overlay / AIGC 徽标条件渲染）

---

## §4 AssetGrid 响应式（M4, 关联 D4/D7）

> 涉及原型: [assets-module-view.md §3.4](./prototypes/assets-module-view.md) + [responsive-breakpoints.md §2](./prototypes/responsive-breakpoints.md)
> 契约: 零契约变更（纯样式）

- [ ] **4.1** T4.1: AssetGrid.tsx 改 grid-cols-2 sm:3 md:4 lg:5 xl:5（30min，关联原型: assets-module-view §3.4）
  - 文件: `src/components/assets/AssetGrid.tsx:20`
  - 现: `grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4`
  - 新: `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 gap-4`
  - 验收: 不同视口宽度列数符合 5/4/3/2 阶梯
- [ ] **4.2** T4.2: AssetsModuleView 顶层调用 useResponsive()（30min，关联原型: responsive-breakpoints §6.1）
  - 文件: `src/modules/assets/AssetsModuleView.tsx` 顶部加 `useResponsive()`
  - 验收: 跨断点切换触发 workbench:responsive:change 事件（控制台可见）
- [ ] **4.3** T4.3: 🔴RED → 🟢GREEN: AssetGrid 响应式断点测试（45min，关联原型: assets-module-view §3.4）
  - 文件: `src/components/assets/__tests__/AssetGrid.test.tsx`（修改）
  - 覆盖: 4 个断点（xs 2 列 / sm 3 列 / md 4 列 / lg 5 列）

---

## §5 URL 同步 8 param（M5, 关联 D5）

> 涉及原型: [assets-module-view.md §3.5](./prototypes/assets-module-view.md)
> 契约: 零契约变更（纯客户端 state 序列化）

- [ ] **5.1** T5.1: 自定义 useUrlSearchParams hook（pushState/popstate + debounce 300ms）（1.5h，关联原型: assets-module-view §3.5）
  - 文件: `src/shared/hooks/useUrlSearchParams.ts`（新增）
  - 实现:
    - 启动时从 `window.location.search` 读取 8 param → 同步到 `useAssetStore`
    - `useAssetStore` 变更时 debounce 300ms → `history.replaceState` 写回
    - 监听 `popstate` 事件 → 重新读取 URL → 更新 store
  - 8 param: `search` / `file_type` / `favorite_only` / `sort_by` / `sort_order` / `mount_id` / `view` / `select`
  - 验收: 刷新页面保持筛选 + 浏览器前进/后退支持筛选恢复
- [ ] **5.2** T5.2: AssetsModuleView 顶层调用 useUrlSearchParams()（30min，关联原型: assets-module-view §3.5）
  - 文件: `src/modules/assets/AssetsModuleView.tsx` 加 `useUrlSearchParams()` 调用
  - 验收: 打开 `?view=grid&search=test` → 页面 view=grid + 搜索框=test
- [ ] **5.3** T5.3: 🔴RED → 🟢GREEN: useUrlSearchParams 单元测试（1h，关联原型: assets-module-view §3.5）
  - 文件: `src/shared/hooks/__tests__/useUrlSearchParams.test.ts`（新增）
  - 覆盖: 5 个 BDD 场景（启动读取 URL / store 变更 debounce 写回 / popstate 重读 / 8 param 正确映射 / 空 URL 不写入）

---

## §6 ModuleToolbar 紧凑（M6, 关联 D1）

> 涉及原型: [assets-module-view.md §2 ModuleToolbar](./prototypes/assets-module-view.md)
> 契约: 零契约变更（仅消费 assetStore + apiClient）

- [ ] **6.1** T6.1: ModuleToolbar 高度 h-10 + 工具栏按钮 32×32px 确认（10min，关联原型: assets-module-view §2 + §7.5）
  - 现状: `h-10 flex items-center gap-2`（已对齐 §7.2 紧凑）
  - 验收: 工具栏按钮 `p-1.5` + 图标 `w-3.5 h-3.5` 满足 32×32 触摸目标
- [ ] **6.2** T6.2: ModuleToolbar 增量添加 TypeDropdown（多选类型筛选）（45min，关联原型: assets-module-view §2 + sidebar-filter §2.2）
  - 实现: 类型多选下拉（image/video/audio/3d_model/text）
  - 联动: `useAssetStore.toggleFileType` + `file_type` URL param
  - 验收: 多选 2 种类型 → file_type=image,video
- [ ] **6.3** T6.3: ModuleToolbar 增量添加 ScanButton / StopScanButton（动态）（30min，关联原型: assets-module-view §2）
  - 实现: 当前无扫描状态联动（isScanning=false 硬编码）
  - 增量: 接入 useScanProgress() hook，根据扫描状态切换 Scan/Stop 按钮
  - 验收: 触发扫描后按钮变 Stop + 进度显示
- [ ] **6.4** T6.4: ModuleToolbar 增量添加 SelectionModeButton（30min，关联原型: batch-states §2）
  - 实现: 顶部 `enterSelectionMode` 触发 → 卡片显示 checkbox
  - 验收: 点击 ☐ 按钮 → 进入批量选择模式

---

## §7 03 default mount 集成（关联 D6）

> 涉及原型: [default-mount-states.md §2-7](./prototypes/default-mount-states.md) + [sidebar-explorer §2.2](./prototypes/sidebar-explorer.md)
> 契约: [03 spec §Scenario 4](../../03-default-asset-mount/spec.md) + [domain-models.md §4.3 `is_default?`](./contracts/domain-models.md)

- [ ] **7.1** T7.1: 验证后端 API 返回 is_default 字段（10min，**后端先行**）
  - 命令: `curl http://127.0.0.1:18080/api/v1/storage-mounts | jq '.[0].is_default'`
  - 验收: 响应包含 `is_default: true/false` 字段
- [ ] **7.2** T7.2: 🔴RED → 🟢GREEN: 03 default mount 集成测试（1h，关联原型: default-mount-states §2-7）
  - 文件: `src/shared/hooks/__tests__/useStorageMounts.contract.test.ts`（增量修改）
  - 覆盖: 3 个 BDD 场景（is_default 字段解析 / 默认挂载点列表排序 / 403 错误处理）

---

## §8 视觉验证 + DOC SYNC（关联 D8）

> 涉及原型: 所有 v4.1 原型视觉回归
> 工具: Playwright + 视觉对比 + dev 服务

- [ ] **8.1** T8.1: 启动 dev 服务 + Playwright 视觉验证（30min，**用户驱动**）
  - 命令: `& "C:\Program Files\Git\bin\bash.exe" -c "cd 'D:/workspace/ai-dev/AIGCMediaDesktop' && bash ./scripts/dev-service.sh start"`
  - 工具: mcp_Playwright_navigate → 资产管理 Tab
  - 验收: 主区域无大卡片 + Sidebar 资源 Tab 紧凑列表
- [ ] **8.2** T8.2: 不同视口（1280×800 / 1024×768）截图（15min）
  - 工具: mcp_Playwright_resize
  - 验收: 1280×800 显示 5 列网格 / 1024×768 显示 4 列网格
- [ ] **8.3** T8.3: 修复视觉差距（如有）（1h）
  - 范围: 任何 v4.1 原型未对齐项
  - 验收: 与 [prototypes/v4.1/](./prototypes/) 视觉一致
- [ ] **8.4** T8.4: DOC SYNC — doc-updater 同步 modules/01-asset-management.md v4.1 增量（**用户驱动**，2h）
  - 触发: implementer 完成后
  - 工具: doc-map-manager skill → doc-updater agent
  - 产出: modules/01-asset-management.md 末尾追加章节

---

## 📊 任务汇总

| 任务组 | 任务数 | 总时间 | 状态 |
|-------|------:|------:|:---:|
| §1 Sidebar 资源 Tab | 4 | 2h | ⏳ |
| §2 主区域大卡片移除 | 4 | 1.5h | ⏳ |
| §3 AssetCard 1:1 + overlay + AIGC | 5 | 2.5h | ⏳ |
| §4 AssetGrid 响应式 | 3 | 1.5h | ⏳ |
| §5 URL 同步 8 param | 3 | 2.5h | ⏳ |
| §6 ModuleToolbar 紧凑 | 4 | 2h | ⏳ |
| §7 03 default mount 集成 | 2 | 1h | ⏳ |
| §8 视觉验证 + DOC SYNC | 4 | 3.5h | ⏳ |
| **总计** | **29** | **~14.5h (3-5 天)** | — |

---

## 🔴 TDD 红绿循环追踪

> 严格模式 V7 要求 TDD 🔴RED → 🟢GREEN。每个 UI 修改必须先写失败测试。

| 任务 | 🔴RED 起点 | 🟢GREEN 终点 | 关联决策 |
|------|---------|-----------|---------|
| T1.4 | SidebarExplorer test 空骨架 | 3 场景通过 | D2, D6 |
| T2.4 | AssetsModuleView test 空骨架 | 2 场景通过 | D1 |
| T3.5 | AssetCard test 空骨架 | 3 场景通过 | D3 |
| T4.3 | AssetGrid test 空骨架 | 4 场景通过 | D4, D7 |
| T5.3 | useUrlSearchParams test 空骨架 | 5 场景通过 | D5 |
| T7.2 | useStorageMounts 增量 test | 3 场景通过 | D6 |
| **总计** | — | **20 场景** | D1-D8 |

---

## ⚠️ 外部依赖（用户/后端驱动）

> 部分任务必须等用户或后端就绪才能继续，**不能并行**。

| 任务 | 阻塞依赖 | 解阻动作 |
|------|---------|---------|
| T2.1 (grep) | 无 | 可立即开始 |
| T7.1 (后端 API 验证) | **后端 migration 012 + is_default 字段已部署** | `curl /storage-mounts` 验证返回 `is_default` |
| T8.1 (Playwright 视觉) | **dev 服务启动** + T1.1-T7.2 全部完成 | `bash ./scripts/dev-service.sh start` |
| T8.4 (DOC SYNC) | T1.1-T8.3 全部完成 | 委派 doc-updater agent |

---

## 🎯 验收门禁（机械判定）

```
[ ] TSC 0 errors（pnpm tsc）
[ ] vitest 全部通过（pnpm vitest run）— 包含 6 个 🔴RED 测试
[ ] Playwright 视觉验证 8 个 P0 步骤（见 closure-checklist.md）
[ ] 1280×800 / 1024×768 截图无 UI 错位
[ ] Sidebar 资源 Tab 紧凑列表 56px/项
[ ] 主区域顶部无大卡片
[ ] AssetCard 1:1 比例
[ ] 工具栏 32×32px 紧凑
[ ] URL 同步 8 param 生效
[ ] 默认挂载点 ⭐ 顶部 + 隐藏删除按钮
[ ] 29 个任务全部 ✅
```

---

## 📋 任务依赖图

```
M1 (§1) ─┐
         ├─→ M2 (§2) ─→ M3 (§3) ─→ M4 (§4) ─→ M5 (§5) ─→ M6 (§6) ─→ §7 ─→ §8
         ↑                          ↑                            ↑
         └─ T2.3 (module-registry) ─┘                            │
         └─ T7.1 (后端 API 验证) ──────────────────────────────────┘
```

---

## 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-10 | 初始 v1 — 增量 UI/UX 修复 Plan 任务清单（29 任务 + 6 🔴RED 测试） | planner |
