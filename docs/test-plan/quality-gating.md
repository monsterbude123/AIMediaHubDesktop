---
layer: fact
---

# v3.0 缰绳工程 — 质量验收体系

> **文档类型**: 工程质量设计  
> **版本**: v3.0.0-alpha.23  
> **日期**: 2026-07-09  

---

## 一、什么是"缰绳工程"

"缰绳"的隐喻：马跑得再快，缰绳在骑手手里 — 代码写得再多，质量在检查体系手里。

缰绳工程 = **在开发的每一步都设置检查点，问题早发现、早修正，不让债务累积到验收阶段**。

```
传统流程:
  开发 → 开发 → 开发 → 开发 → 验收(发现一堆问题) → 返工 → 返工

缰绳工程:
  开发 ──→ 检查点1 ──→ 开发 ──→ 检查点2 ──→ 开发 ──→ 检查点3
   ↑问题立即发现                                                        → 最终验收(无意外)
```

---

## 二、四级质量门禁体系

```
┌────────────────────────────────────────────────────────────┐
│                     质量门禁金字塔                           │
│                                                            │
│                    ┌──────────┐                             │
│                    │ L4 发布门 │  ← Tauri打包 + E2E全量     │
│                    ├──────────┤                             │
│                   ┌┤ L3 集成门 │  ← 集成测试 + 文档一致性    │
│                   │├──────────┤                             │
│                  ┌┤│ L2 代码门 │  ← 单元测试 + lint + 检查清单│
│                  ││├──────────┤                             │
│                 ┌┤││ L1 编译门 │ ← cargo check + tsc + lint │
│                 │││├──────────┤                             │
│                 ││││          │                             │
│                 ▼▼▼▼          │                             │
│              每次保存/提交自动触发                            │
└────────────────────────────────────────────────────────────┘
```

### L1 — 编译门（每次保存触发）

**目标**: 代码能编译，类型不出错。

| 检查项 | 工具 | 触发时机 | 通过标准 |
|--------|------|----------|----------|
| Rust 编译检查 | `cargo check` | 保存时 / pre-commit | 0 errors |
| Rust 代码风格 | `cargo clippy -- -D warnings` | pre-commit | 0 warnings |
| Rust 格式化 | `cargo fmt --check` | pre-commit | 格式一致 |
| TS 类型检查 | `tsc --noEmit` | 保存时 / pre-commit | 0 errors |
| TS 代码风格 | `eslint` | 保存时 | 0 errors |
| 文件行数检查 | 自定义脚本 | pre-commit | 所有文件 <400行 |

**Rust 配置** (`Cargo.toml`):
```toml
[lints.clippy]
# 禁止 any 类型操作
unwrap_used = "deny"
expect_used = "deny"
# 禁止空匹配分支
wildcard_enum_match_arm = "deny"
```

**TypeScript 配置** (`tsconfig.json`):
```json
{
  "compilerOptions": {
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": true
  }
}
```

**ESLint 配置**:
```json
{
  "rules": {
    "@typescript-eslint/no-explicit-any": "error",
    "no-empty": ["error", { "allowEmptyCatch": false }],
    "no-console": "warn"
  }
}
```

#### L1-AppConfig 5 控件单测要求（00-02-app-shell 增量 C12/C13 — 2026-07-07）

> 适用范围：`src/components/settings/SettingItem.tsx` 的 5 控件分支。
> 工件路径：`src/components/settings/__tests__/SettingItem.test.tsx`（7 个测试）。
> 契约来源：`docs/modules/00-02-app-shell.md` §6.6（4 Store 隔离 + 严格 action 边界）+ Zustand 5 文档 § useShallow。

| # | 控件 | 验证点 | 校验失败处理 | 路径 |
|---|------|--------|-------------|------|
| L1-CFG-SW | `switch` | 渲染 Switch 组件 + `onCheckedChange(true/false)` → `setSetting(id, true/false)` → store 更新 | 非法 boolean → E_CONFIG_BOOLEAN_INVALID | `SettingItem.test.tsx:SwitchControl` |
| L1-CFG-SE | `select` | 渲染原生 `<select>` + 选项列表 + 选中后 `onChange` → `setSetting(id, value)` | 非法 enum → E_CONFIG_THEME_INVALID | `SettingItem.test.tsx:SelectControl` |
| L1-CFG-SL | `slider` | 渲染 `<input type=range>` + min/max/step + 拖动 → `setSetting(id, number)` | 越界 → E_CONFIG_*_OUT_OF_RANGE | `SettingItem.test.tsx:SliderControl` |
| L1-CFG-TX | `text` | 渲染 `<Input type=text>` + maxLength/pattern + 受控输入 → `setSetting(id, string)` | 暂不校验（trusted source） | `SettingItem.test.tsx:TextControl` |
| L1-CFG-NU | `number` | 渲染 `<Input type=number>` + min/max/integer + clamp → `setSetting(id, number)` | 越界 → E_CONFIG_*_OUT_OF_RANGE | `SettingItem.test.tsx:NumberControl` |
| L1-CFG-LB | label 渲染 | `<Label htmlFor=...>` 正确指向控件 + 渲染 description | — | `SettingItem.test.tsx:label` |
| L1-CFG-EV | 事件冒泡 | onChange 异常被吞掉 + console.warn 输出 | — | `SettingItem.test.tsx:errorSwallow` |

---

### L2 — 代码门（每次提交触发）

**目标**: 代码逻辑正确、测试覆盖。

| 检查项 | 工具 | 通过标准 |
|--------|------|----------|
| Rust 单元测试 | `cargo test` | 全部通过 |
| 前端单元测试 | `vitest run` | 全部通过 |
| 覆盖率(后端) | `cargo llvm-cov` | >80% |
| 覆盖率(前端) | `vitest --coverage` | >80% |
| 依赖检查 | `cargo udeps` | 无未使用依赖 |
| 循环依赖检查 | `cargo tree --invert` | 无循环 |
| 设计原则检查 | 人工 Code Review | 对照原则清单逐条通过 |

#### L2-AppConfig 持久化集成测试（00-02-app-shell 增量 C12/C13 — 2026-07-07）

> 适用范围：`useAppConfigStore` 持久化与跨标签页同步集成测试。
> 工件路径：`src/__tests__/integration/appConfig.persist.test.ts`（7 个测试）。

| # | 测试项 | 验证点 | 路径 |
|---|--------|--------|------|
| L2-CFG-01 | localStorage 写入 | `setSetting('ui.theme', 'dark')` → `localStorage['aigc-app-config-v1']` 含 `state.config.container.ui.theme = 'dark'` | `appConfig.persist.test.ts:basicPersist` |
| L2-CFG-02 | localStorage 读取 | 预填 localStorage → `useAppConfigStore.getState().getSetting('ui.theme')` 等于预填值 | `appConfig.persist.test.ts:hydrate` |
| L2-CFG-03 | partialize 仅持久化 container | `registerContribution({ moduleId: 'test', items: [] })` → 刷新页面 → `useAppConfigStore.getState().config.contributions` 为空（不持久化 contributions）| `appConfig.persist.test.ts:partialize` |
| L2-CFG-04 | merge 合并默认值 | 旧版本 localStorage 缺 `editor.fontSize` → 加载后 `editor.fontSize === 14`（默认值兜底）| `appConfig.persist.test.ts:mergeDefaults` |
| L2-CFG-05 | 跨 tab 同步（正常） | tab A `setSetting('ui.theme', 'dark')` → 模拟 tab B `storage` 事件 → tab B store 已更新 | `appConfig.persist.test.ts:crossTabSync` |
| L2-CFG-06 | 跨 tab 同步（null/不匹配 key） | `storage` 事件 `e.key === null` 或 `e.key !== 'aigc-app-config-v1'` → 静默忽略 | `appConfig.persist.test.ts:crossTabIgnore` |
| L2-CFG-07 | 跨 tab 同步（非法 JSON） | `storage` 事件 `e.newValue = 'invalid{'` → 静默忽略，不抛错 | `appConfig.persist.test.ts:crossTabParseFail` |

### L3-C14 DnD 体验 vscode 化（增量 — 2026-07-07）

| 维度 | 要求 | 验证 |
|------|------|------|
| DropOverlay 挂载/卸载 | INV-DND-VSC-01: draggingTab 严格同步 | V-DND-OVERLAY-MOUNT-01 (6 用例) |
| 阈值 25/75 对称 | INV-DND-VSC-02: DEFAULT_THRESHOLDS 比例 | V-DND-THRESH-01 (8 用例) |
| 阈值可配置 | 向后兼容 33% 行为 | V-DND-THRESH-02 (10 用例) |
| SplitPreview 颜色 | INV-DND-VSC-03: 边缘=蓝/中心=绿 | V-DND-PREVIEW-COLOR-01 (10 用例) |
| DragGhost 渲染 | data-component="drag-ghost" DOM 存在 | V-DND-GHOST-VISIBLE-01 (8 用例) |

**L3 验收标准**: 5 维度全部 PASS + 42 用例 100% 通过 + 0 严重 DRIFT

### L3-C15 Workbench 布局 4 个回归 Bug 修复（增量 — 2026-07-09）

| 维度 | 要求 | 验证 |
|------|------|------|
| TabPane per-leaf TabBar 恢复 | INV-LAYOUT-03: TabPane 总是含 per-leaf `<WorkbenchTabBar leafScope={...} />` | V-LAYOUT-01 (3+ 用例，含 per-leaf 渲染 / drop target 锁定 / 跨 leaf 隔离) |
| Global TabBar 条件挂载 | INV-LAYOUT-04: DesktopShell 顶部 global 仅在 `root.type === 'leaf'` 时挂载 | V-LAYOUT-02 (2+ 用例，含 leaf/split 模式切换) |
| SplitResizeHandle 拖动无抖动 | INV-LAYOUT-02: mousedown 锁定 + mousemove 不读 DOM + mouseup 归一化 | V-LAYOUT-03 (3+ 用例) + V-LAYOUT-04 (2+ 用例，含 split:resize:start/move/end 事件可观测) |
| 嵌套 split wrapper 强制 flex | INV-LAYOUT-01: child wrapper 含 `flex flex-col overflow-hidden` | V-LAYOUT-05 (3+ 用例，含单层 split / 嵌套 split / 二次分屏后高度) |
| Term consistency | 4 个核心术语在 spec/contract/design 三处一致 | V-LAYOUT-06 (1+ 用例，含 c15-layout-contract.test.tsx 的 `defaultGlobalTabBarCondition` 契约) |

**L3 验收标准**: 5 维度全部 PASS + ≥ 15 用例 100% 通过 + 0 严重 DRIFT + 4 个核心术语交叉引用一致 + 4 个 INV-LAYOUT-01~04 不变式全部就位 + 6 个 V-LAYOUT-01~06 校验规则全部就位

### L3-LOGS BottomPanel 日志 Tab（增量 — 2026-07-10）

> **来源**: `docs/modules/12-bottom-panel-logs.md` + `docs/prototypes/components/log-viewer.md`（2026-07-10 Phase 9 Archive 迁移自 `docs/specs/changes/12-bottom-panel-logs/`）
> **实施状态**: 🟢 已实现 + LogsView 崩溃修复 Round 1+2+3（2026-07-10），Review 4.45/5.0 APPROVE
> **验收路径**: src-tauri/src/api/logs.rs + src/components/bottom-panel/LogsView.tsx（源码保留原位）

| 维度 | 要求 | 验证 |
|------|------|------|
| 4 端点契约 | GET/DELETE /api/logs + GET /api/logs/stream (SSE) + GET /api/logs/export | V-LOGS-API-01 (12 用例：4 端点 happy path + 4 端点错误码 + 4 端点过滤参数) |
| ring buffer 行为 | INV-LOGS-01: 10K FIFO 淘汰 + next_id 不持久化 | V-LOGS-BUFFER-01 (6 用例：满容量淘汰 / 重复清空幂等 / next_id 单调) |
| broadcast 溢出 | INV-LOGS-02: 1024 容量 + 慢消费者踢出 + emit error 事件 | V-LOGS-BROADCAST-01 (4 用例：溢出检测 / Lagged 错误 / 慢消费者恢复) |
| tracing Layer 拦截 | INV-LOGS-03: 所有 event 含 target+level + LogSource 映射正确 | V-LOGS-LAYER-01 (5 用例：target 前缀映射 / 9 源覆盖 / 缺字段 422 错误) |
| SSE 推送 | 实时 + 30s heartbeat + reconnect 4 变体 | V-LOGS-SSE-01 (8 用例：连接 / heartbeat / 推送 / 重连 attempt 1-3 / 失败 fallback) |
| React 虚拟滚动 | 10,000 条 ≥ 55 FPS + 选中复制 + 过滤 AND 逻辑 | V-LOGS-UI-01 (10 用例：默认渲染 / 4 状态合订 / 过滤性能 / 选中交互) |
| 工具栏导出 | JSON/Text 双格式 + 文件名含 UTC 时间戳 | V-LOGS-EXPORT-01 (4 用例：JSON 数组 / Text 单行 / 过滤透传 / 空 buffer) |

**L3 验收标准**: 7 维度全部 PASS + 49 用例 100% 通过（28 Rust + 30 React + 9 跨层）+ 0 严重 DRIFT + 3 个 INV-LOGS-01~03 不变式全部就位

### L3-DIAG BottomPanel 问题 Tab 后端（增量 — 2026-07-10）

> **来源**: `docs/modules/00-03-diagnostic.md`（2026-07-10 Archive 迁移）+ 消费方契约  
> **实施状态**: 📐 Plan + Closure-Define 完成（待 Implement）  
> **验收路径**: src-tauri/src/api/diagnostic.rs + src/services/diagnostic.rs

| 维度 | 要求 | 验证 |
|------|------|------|
| 4 端点契约（消费 15 锁字面） | GET /api/diagnostic/issues + POST /api/diagnostic/issues (resolve) + DELETE /api/diagnostic/issues/:id + GET /api/diagnostic/export (ZIP) | V-DIAG-API-01 (4 用例：路由/字段/错误码 100% 对齐 15 消费方) |
| SQLite 持久化 | `diagnostic_issues` 1 表 + 2 索引 + 9 列 | V-DIAG-DB-01 (3 用例：插入/查询/索引使用 explain query plan) |
| emit 公共 API | `services::diagnostic::emit_diagnostic_issue()` 不阻塞 | V-DIAG-EMIT-01 (5 用例：4 source 覆盖 / level 枚举 / context_json 序列化 / 异步非阻塞) |
| ZIP 导出 | meta.json + incidents.json + logs.txt LIMIT 10000 + 单文件 ≤ 1MB | V-DIAG-EXPORT-01 (3 用例：3 文件齐全 / LIMIT 应用 / 1MB 截断) |
| 消费方契约零回流 | 03-06-bottom-panel-problems 路由/字段/错误码 100% 对齐 18 字面契约 | V-DIAG-CONSUMER-01 (1 用例：grep 比对 15 引用与 18 字面契约) |

**L3 验收标准**: 5 维度全部 PASS + 16 用例 100% 通过 + 0 严重 DRIFT + 4 端点零回流 15 消费方契约

**Code Review 检查清单** (每次PR必须完成):

```
[ ] SRP:   每个文件/函数只做一件事？
[ ] OCP:   新增功能是否需要修改已有代码？
[ ] LSP:   trait实现是否遵守约定行为？
[ ] ISP:   trait中是否有"不适用"的方法？
[ ] DIP:   模块间依赖是否通过抽象？
[ ] KISS:  有没有过度设计？
[ ] DRY:   有没有重复代码？
[ ] YAGNI: 有没有 MVP 不需要的功能？
[ ] 错误处理: 所有 Result 都被处理了？
[ ] unwrap:  生产代码中没有 unwrap()？
[ ] 文件行数: 所有文件 <400行？
[ ] 类型安全: 没有 any 类型？没有 .js 文件？
[ ] 空catch:  没有空的错误处理？
```

---

### L3 — 集成门（每个模块完成触发）

**目标**: 模块间协作正确、文档一致。

| 检查项 | 工具 | 通过标准 |
|--------|------|----------|
| 集成测试 | `cargo test --test integration` | 全部通过 |
| API 合约测试 | `cargo test --test contracts` | 全部通过 |
| SSE 测试 | 测试工具 | 连接稳定、断线重连正常 |
| 文档一致性 | 人工检查 | 代码变更在对应模块文档中有记录 |
| API 文档同步 | utoipa/swagger | 自动生成，与代码一致 |
| 性能基准 | `cargo bench` | 不超过基线20% |

**模块完成 DOD (Definition of Done)**:

```
模块完成 = 以下全部满足:
  [ ] 本模块的 L1 + L2 门禁通过
  [ ] 本模块与上游模块的集成测试通过
  [ ] 本模块的 API 文档已更新
  [ ] 本模块的设计文档已更新（含变更记录）
  [ ] 本模块的测试用例覆盖了主要流程和异常路径
  [ ] 本模块没有已知的 bug（所有发现的 bug 已修复）
```

---

### L4 — 发布门（发布前触发）

**目标**: 可交付的桌面应用。

| 检查项 | 工具 | 通过标准 |
|--------|------|----------|
| 全量E2E测试 | Playwright | 核心用户旅程全部通过 |
| Tauri打包 Windows | `cargo tauri build` | 安装/启动/功能正常 |
| Tauri打包 macOS | `cargo tauri build --target aarch64-apple-darwin` | 安装/启动/功能正常 |
| 安装包体积 | 文件大小检查 | <20MB |
| 启动时间 | 手动测量 | <3s冷启动 |
| 内存占用(闲置) | 任务管理器 | <50MB |
| 交叉平台兼容 | 实际安装测试 | Win10/Win11/macOS 14+ |
| 安全扫描 | `cargo audit` | 0 严重漏洞 |

**E2E 核心用户旅程** (必须通过的场景):

```
旅程1: 首次使用
  启动应用 → 挂载本地文件夹 → 扫描资产 → 查看资产列表 → 查看资产详情

旅程2: AI服务配置
  导航到AI服务 → 添加 OpenAI 兼容端点 → 验证连接 → 查看可用模型列表

旅程3: AIGC生成
  提交文生图任务 → 查看队列状态 → 等待完成 → 自动入库 → 查看生成结果

旅程4: 标签管理
  查看资产 → 添加标签(角色/风格/质量) → 按标签筛选 → 确认筛选结果

旅程5: 插件集成 (v3.0.0-alpha.4 更新)
  启动应用 → 插件已放在 src/plugins/ 目录 → 平台自动发现
  → 设置中启用插件 → 侧边栏出现插件菜单 → 插件通过 @shared 查询资产
  → 插件提交任务 → 任务完成后通过 events.ts 事件总线通知插件
  → 产出资产自动入库
```

---

## 三、自动化 CI/CD 管线

```
Git Push
    │
    ▼
┌─────────────────┐
│  L1 编译门       │  ← cargo check + cargo clippy + cargo fmt + tsc + eslint
│  (并行, ~2min)   │
└────────┬────────┘
         │ 通过
         ▼
┌─────────────────┐
│  L2 代码门       │  ← cargo test + vitest + llvm-cov
│  (并行, ~5min)   │
└────────┬────────┘
         │ 通过
         ▼
┌─────────────────┐
│  L3 集成门       │  ← 集成测试 + API合约测试 + 文档检查
│  (~10min)        │  (仅在 PR target=main 时触发)
│                   │  额外: 插件隔离测试 + manifest schema校验
└────────┬────────┘
         │ 通过
         ▼
┌─────────────────┐
│  L4 发布门       │  ← E2E + 打包 + 安全扫描
│  (~20min)        │  (仅在 tag push 时触发)
└─────────────────┘
```

---

## 四、测试策略矩阵

| 测试类型 | 覆盖目标 | 工具 | 频率 |
|----------|----------|------|------|
| **单元测试(后端)** | 每个纯函数的正常/边界/异常路径 | `#[test]` + mockall | 每提交 |
| **单元测试(前端)** | 每个组件/hook的正常/异常渲染 | Vitest + testing-library | 每提交 |
| **集成测试(后端)** | 模块间协作 + 数据库读写 | `cargo test --test integration` | 每PR |
| **合约测试(API)** | API的请求/响应格式 | reqwest + assert_json | 每PR |
| **插件隔离测试** | 插件A不能访问插件B的数据、不能直接操作数据库 | reqwest + 断言HTTP 403 | 每PR |
| **manifest 校验** | manifest.json schema 正确性 | JSON Schema validator | 每插件提交 |
| **SDK 兼容性测试** | SDK 对平台新版本的兼容 | SDK e2e tests | 每发布 |
| **E2E测试** | 核心用户旅程 | Playwright | 每发布 |
| **性能测试** | 扫描速度、队列吞吐 | criterion | 每发布 |

---

## 五、债务管理策略

### 5.1 技术债务分级

| 级别 | 定义 | 处理策略 |
|------|------|----------|
| **P0 阻塞** | 功能bug、安全漏洞 | 立即修复，阻塞发布 |
| **P1 高** | 影响开发效率的问题 | 当前Sprint内修复 |
| **P2 中** | 代码异味、不合理抽象 | 记入backlog，下个Sprint |
| **P3 低** | 命名不佳、注释过时 | 顺手修复，不单独排期 |

### 5.2 插件相关债务红牌

新增插件体系特有的质量红线：

| 债务类型 | 红线 |
|----------|------|
| 核心代码 import 插件代码 | **0容忍** — 插件代码只在 `plugins/` 目录 |
| 插件绕过 SDK 直接调平台内部 API | **0容忍** — 必须走 SDK |
| 插件直接读写 SQLite | **物理禁止** — 插件无数据库连接信息 |
| manifest 缺少版本声明 | 不允许安装 |
| SDK 版本与平台版本不兼容 | 插件不加载，提示升级 |

### 5.2 债务可视化

每个Sprint结束时更新债务看板：

```
债务看板 (Sprint N):
  P0: 0  ← 必须为0
  P1: 2  ← 趋势: ↓
  P2: 5  ← 趋势: →
  P3: 12 ← 趋势: ↑ (新增5个)

行动:
  - P0必须清零
  - P1不超过3个
  - P2趋势不能持续上升超过2个Sprint
```

### 5.3 代码质量红线

以下红线基于业界桌面应用开发中的常见问题设定：

| 债务类型 | 红线 |
|----------|------|
| TypeScript `.js` 文件 | **0个** — 全部为 `.ts` 或 `.tsx` |
| `any` 类型 | **0个** — ESLint error |
| 空错误处理 | **0个** — Rust Result 强制处理 |
| 文件行数 >400 | **0个** — 硬上限 |
| `unwrap()` / `expect()` | 生产代码 **0个** |
| TypeScript strict | **必须全开** |

---

## 六、工具链总览

| 类别 | Rust侧 | TypeScript侧 |
|------|--------|-------------|
| 编译检查 | `cargo check` | `tsc --noEmit` |
| Lint | `cargo clippy` | `eslint` |
| 格式化 | `cargo fmt` | `prettier` |
| 单元测试 | `cargo test` | `vitest` |
| 覆盖率 | `cargo llvm-cov` | `vitest --coverage` |
| 基准测试 | `criterion` | — |
| 依赖审计 | `cargo audit` | `npm audit` |
| 未使用依赖 | `cargo udeps` | `knip` |
| 循环依赖 | `cargo tree --invert` | `madge` |
| API文档 | `utoipa` (Swagger) | — |
| E2E测试 | — | `playwright` |
| 安全扫描 | `cargo deny` | `npm audit` |
| 文件行数 | 自定义脚本 | 自定义脚本 |

---

## 七、25-asset-deduplication 资产去重门禁（增量 — 2026-07-19）

> **来源**: [docs/specs/changes/25-asset-deduplication/spec.md](../specs/changes/25-asset-deduplication/spec.md) §2-4 + [docs/plans/25-asset-deduplication/design.md](../plans/25-asset-deduplication/design.md) §6
> **实施状态**: 🟢 **Code 阶段完成**（Phase A 后端 2.0d + Phase B 前端 1.8d + Phase C E2E+DocSync 0.5d = 4.3d）— 12 contract test 100% 通过 + 8 unit test 100% 通过 + 5 E2E 场景 test.skip 待 dev-service 启动后跑通 + 38 截图骨架就位 + Doc-Sync #2 完成
> **验收路径**: src-tauri/src/services/dedup.rs + src-tauri/src/api/assets.rs + src/shared/api/asset/dedupe.ts + e2e/dedup.spec.ts

### 7.1 L1 合约测试门 — 12 个 `#[tokio::test]`（src-tauri/tests/asset_dedup_contract_test.rs）

> 全部跑通 + 0 errors。**RED-first**：先看测试失败，再写实现。

| # | 测试函数 | 引用规则 | 验证点 |
|---|---------|---------|--------|
| CT-DEDUP-01 | `get_duplicates_returns_grouped_assets` | BDD-1 | `GET /duplicates` 返回 groups 数组，items 按 modified_time ASC |
| CT-DEDUP-02 | `get_duplicates_filters_by_file_type` | BR-2 | `?file_type=image` 排除 video/audio/text/model |
| CT-DEDUP-03 | `get_duplicates_excludes_unique_hashes` | BR-10 | `HAVING COUNT(*) > 1`，unique 不返回 |
| CT-DEDUP-04 | `get_duplicates_paginates_correctly` | BR-4 | `?page=&page_size=` 分页 + total_groups 正确 |
| CT-DEDUP-05 | `list_assets_duplicates_only_filters` | 2.2 向后兼容 | `?duplicates_only=1` 仅返回有重复的资产 |
| CT-DEDUP-06 | `post_dedupe_keep_newest_deletes_older` | BDD-2 | `strategy=keep_newest` 保留各组最新，删除其余 |
| CT-DEDUP-07 | `post_dedupe_keep_oldest_deletes_newer` | BDD-2 反向 | `strategy=keep_oldest` 保留各组最旧 |
| CT-DEDUP-08 | `post_dedupe_keep_all_is_noop` | BDD-7 | `strategy=keep_all` 不删任何记录，note 字段说明 |
| CT-DEDUP-09 | `post_dedupe_preview_mode_doesnt_modify` | BR-9 | `preview=true` 不修改 DB，返回 DedupeResponse 同结构 |
| CT-DEDUP-10 | `post_dedupe_skips_cross_mount` | BDD-3 + INV-4 | 跨盘组全进 skipped[]，无 deleted_ids |
| CT-DEDUP-11 | `post_dedupe_returns_409_when_scanning` | BDD-5 | 扫描持锁期间 POST /dedupe → 102001 + 409 |
| CT-DEDUP-12 | `post_dedupe_rolls_back_on_failure` | BDD-6 | 任意 DELETE 失败 → ROLLBACK + 500，DB 无变化 |

**L1 验收标准**: 12 个 contract test 100% 通过 + 0 errors + 0 warnings

### 7.2 L3 集成门 — 5 个 E2E 场景（e2e/dedup.spec.ts）

> **来源**: spec.md §4 E2E-1 ~ E2E-5 + prototypes/ 共 4 文件（sidebar-filter / assets-module-view / dedupe-confirm-dialog / dedupe-result-dialog）
> **实施状态**: 🟡 骨架完成（5 场景 + 38 截图代码就位），`test.skip` 待 dev-service 启动后切到 `test()` 跑通

| # | 场景 | 引用 | 验收产出 |
|---|------|------|---------|
| E2E-DEDUP-1 | Sidebar 复选框 → URL 同步 → 主视图过滤 | c6, c7 | 7 截图 + URL 状态机日志 |
| E2E-DEDUP-2 | 完整去重流程（keep_newest） | c8, c9, c10, c11 | 13 截图 + DB 状态验证 |
| E2E-DEDUP-3 | 跨挂载点保护可视化 | c9（跨盘 badge） | 6 截图 + DB 状态验证 |
| E2E-DEDUP-4 | 文件被占用（事务回滚） | BDD-6 | 8 截图 + DB + 文件系统状态 |
| E2E-DEDUP-5 | 无重复时 UI 状态（disabled） | c7 | 4 截图 + 接口日志 |
| **辅助** | `e2e/helpers/seedDedupData.{js,d.ts}` + `scripts/seed_dedup_assets.py` | T17 | Python sqlite3 直写 + 6 资产 + 2 mount fixtures |

**L3 验收标准**: 5 个 E2E 场景 100% 通过 + 38 截图全产出 + 0 严重 DRIFT + URL 状态机日志可追踪

**已知环境依赖**（待 dev-service 启动后跑通）:
- Vite dev (127.0.0.1:1420) + Axum (127.0.0.1:18080)
- DB 路径: `app_data.db`（config.toml `[database].path`）
- Python 3.10+（执行 `scripts/seed_dedup_assets.py`）
- Playwright `pnpm playwright install chromium`

### 7.3 L2 单元测试门 — 服务层（src-tauri/src/services/dedup.rs）

> 8 个单元测试覆盖：3 策略 + preview + 跨盘 + 互斥 + 回滚 + 缩略图幂等
> **实施状态**: 🟢 Code 完成，8/8 通过

| # | 测试函数 | 覆盖规则 |
|---|---------|---------|
| UT-DEDUP-01 | `test_preview_keeps_newest_strategy` | BDD-2, BR-1 |
| UT-DEDUP-02 | `test_preview_keeps_oldest_strategy` | BDD-2 反向, BR-1 |
| UT-DEDUP-03 | `test_cross_mount_protected` | INV-4, BR-6 |
| UT-DEDUP-04 | `test_empty_db_returns_no_groups` | BR-10 |
| UT-DEDUP-05 | `test_thumbnail_cleanup_idempotent` | INV-3, BR-7 |
| UT-DEDUP-06 | `test_keep_all_is_noop` | BDD-7, BR-8 |
| UT-DEDUP-07 | `test_preview_does_not_modify_db` | BR-9 |
| UT-DEDUP-08 | `test_transaction_rollback_on_failure` | BDD-6 |

### 7.4 性能门禁

| 场景 | 数据量 | 目标 | 验证方式 |
|------|--------|------|---------|
| `GET /duplicates` 10k 资产 | ~500 组 | **< 500ms (p95)** | `cargo bench`（可选）/ 集成测试 |
| `POST /dedupe` 1k 资产 | 1000 条 DELETE | < 5s | 集成测试 |
| 缩略图清理 100 个 | — | < 2s（含 IO） | 集成测试 |
| 单次操作上限 | — | ≤ 1000 group | 超出 → 102003 + 400 |

**SQL 性能关键**: `idx_assets_file_hash` 索引（schema.sql:32 验证存在）保证 `GROUP BY file_hash HAVING COUNT(*) > 1` 走索引，O(groups × items)。

### 7.5 DRIFT 守门检查

- [ ] `list_assets` 签名变更 = `Option<bool>` + `unwrap_or(false)` → 旧 query 不传时**行为不变**（向后兼容）
- [ ] `POST /dedupe` 响应结构 = `DedupeResponse { deleted_ids, kept_ids, skipped, failed, freed_bytes, warnings }` 与 `api-contracts.md §1.3` 字面一致
- [ ] `BatchDeleteFailure` 复用（ponytail）— `DedupeResponse.failed` 字段类型来自 `models/asset.rs:229`
- [ ] 错误码 `102001 / 102002 / 102003` 与 modules/01 §8 错误处理表字面一致
- [ ] 跨盘保护优先级 = `cross_mount_filter → strategy → DELETE`（ADR-5 决策路径不漂移）

**L3 验收总标准**: 12 contract + 8 unit + 5 E2E 全部通过 + 性能门禁达标 + 5 项 DRIFT 守门通过

**Code 阶段交付清单（2026-07-19 实现完成）**:

| Phase | 任务 | 状态 | 关键产出 |
|-------|------|------|---------|
| A 后端 | T1-T8（8 tasks） | 🟢 100% | `services/dedup.rs` + `models/asset.rs` 加 `DedupeGroup/DedupeResponse/DedupeStrategy/AssetListQuery.duplicates_only` + `AppState.dedupe_lock: Arc<Mutex<()>>` + `api/assets.rs` 加 2 handler + 路由注册 + 12 contract test + 8 unit test |
| B 前端 | T9-T16.5（8 tasks） | 🟢 100% | `src/shared/api/asset/dedupe.ts` + `src/shared/hooks/useUrlSearchParams` 扩展 `duplicates` 键 + `assetStore.duplicatesOnly` + `SidebarFilter.tsx` 复选框 + `AssetsModuleView` 集成 + 3 Dialog（Preview/Confirm/Result） |
| C E2E+Doc | T17 + T18 | 🟡 骨架完成 | `e2e/dedup.spec.ts` 5 场景 + 38 截图 + `e2e/helpers/seedDedupData.{js,d.ts}` + `scripts/seed_dedup_assets.py` + Doc-Sync #2（本节更新）|

**红旗 / 开放问题（Code 阶段后）**:
- ⚠️ 红旗-3：10k 资产性能基线在 E2E 阶段通过 mock 或真实数据验证 → **环境受限（dev-service 未启动），记录限制 + 建议 E2E 环境完整化后再跑**
- ⚠️ E2E-4 事务回滚需 OS 级锁文件（Windows `fsutil file`），当前仅 seed 资产，回滚验证逻辑已在 BDD-6 单元测试中覆盖
- ⚠️ `e2e-15-*` 等历史 E2E 文件与本测试无共享 fixture，需各自 setup/teardown

---

> **核心原则**: 质量不是"检查出来的"，而是"设计出来的"。缰绳工程的目标是让问题在产生的那一刻就被发现，而不是积累到发布前一天。
