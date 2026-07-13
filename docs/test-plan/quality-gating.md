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

#### L1-AppConfig 5 控件单测要求（10-app-shell 增量 C12/C13 — 2026-07-07）

> 适用范围：`src/components/settings/SettingItem.tsx` 的 5 控件分支。
> 工件路径：`src/components/settings/__tests__/SettingItem.test.tsx`（7 个测试）。
> 契约来源：`docs/modules/10-app-shell.md` §6.6（4 Store 隔离 + 严格 action 边界）+ Zustand 5 文档 § useShallow。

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

#### L2-AppConfig 持久化集成测试（10-app-shell 增量 C12/C13 — 2026-07-07）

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

> **来源**: `docs/modules/18-diagnostic-issues-api.md`（2026-07-10 Archive 迁移）+ 15 消费方契约  
> **实施状态**: 📐 Plan + Closure-Define 完成（待 Implement）  
> **验收路径**: src-tauri/src/api/diagnostic.rs + src/services/diagnostic.rs

| 维度 | 要求 | 验证 |
|------|------|------|
| 4 端点契约（消费 15 锁字面） | GET /api/diagnostic/issues + POST /api/diagnostic/issues (resolve) + DELETE /api/diagnostic/issues/:id + GET /api/diagnostic/export (ZIP) | V-DIAG-API-01 (4 用例：路由/字段/错误码 100% 对齐 15 消费方) |
| SQLite 持久化 | `diagnostic_issues` 1 表 + 2 索引 + 9 列 | V-DIAG-DB-01 (3 用例：插入/查询/索引使用 explain query plan) |
| emit 公共 API | `services::diagnostic::emit_diagnostic_issue()` 不阻塞 | V-DIAG-EMIT-01 (5 用例：4 source 覆盖 / level 枚举 / context_json 序列化 / 异步非阻塞) |
| ZIP 导出 | meta.json + incidents.json + logs.txt LIMIT 10000 + 单文件 ≤ 1MB | V-DIAG-EXPORT-01 (3 用例：3 文件齐全 / LIMIT 应用 / 1MB 截断) |
| 消费方契约零回流 | 15-bottom-panel-problems 路由/字段/错误码 100% 对齐 18 字面契约 | V-DIAG-CONSUMER-01 (1 用例：grep 比对 15 引用与 18 字面契约) |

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

> **核心原则**: 质量不是"检查出来的"，而是"设计出来的"。缰绳工程的目标是让问题在产生的那一刻就被发现，而不是积累到发布前一天。
