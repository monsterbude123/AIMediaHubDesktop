# Design: 01-scaffold-foundation — 项目脚手架

> **变更编号**: 01  
> **阶段**: plan → design  
> **日期**: 2026-07-06  
> **依赖**: 00-base-prepare（Tauri 项目骨架 + 前端构建管线，当前 review 阶段）  
> **输入**: [spec.md](specs/spec.md) · [proposal.md](proposal.md) · [contracts/](contracts/) · [ARCHITECTURE.md](../../../ARCHITECTURE.md) · [adr.md](../../../adr.md)

---

## 1. 方案对比

### 1.1 方案 A（推荐）：Tauri 集成 Axum 模式

**核心思路**：Axum 作为独立 HTTP server 在 Tauri 进程中运行，前端通过 HTTP 调用 `127.0.0.1:18080`，与 Tauri IPC 解耦。

```
main.rs 启动流程:
  Tauri Builder → setup hook → tracing_init → AppConfig → DB pool → migrate
  → PluginRegistry scan → 构建 Axum Router → tokio::spawn(axum::serve)
  → Tauri 窗口创建 + 前端加载
```

| 维度 | 评分 | 说明 |
|------|:----:|------|
| **复杂度** | 🟡 中 | 需要管理 Axum 生命周期 + Tauri 生命周期；两者共享 Tokio runtime（ADR-002 承诺零额外开销） |
| **性能** | 🟢 优 | HTTP localhost 通信延迟 ~0.1ms，Tower 中间件成熟（trace/cors/timeout），SSE 原生支持 |
| **前端代码差异** | 🟢 一致 | 前端全部通过 `ApiClient` → `fetch()` 调后端；纯 HTTP，不依赖 Tauri IPC |
| **可测试性** | 🟢 优 | 后端可脱离 Tauri 独立测试（`axum_test::TestServer` + 内存 SQLite）；前端可用 vitest + mock fetch |
| **插件友好** | 🟢 优 | 插件只需知道 `127.0.0.1:18080/api/v1`，不依赖 Tauri SDK；未来可跨进程 |
| **与 spec 对齐** | 🟢 100% | spec.md §6.1 明确 Axum 共存策略；全部 6 REST + 1 SSE 端点天然实现 |

### 1.2 方案 B：Tauri Command 模式

**核心思路**：纯 Tauri invoke（IPC），前后端通过 Tauri command 通信，Axum 仅用于 SSE 推送。

```
前端调用: invoke('list_plugins') → Rust #[tauri::command] → 返回 PluginInfo[]
SSE 推送: Axum 仅监听 SSE endpoint，其他全部走 IPC
```

| 维度 | 评分 | 说明 |
|------|:----:|------|
| **复杂度** | 🔴 高 | 两条通信路径：IPC（Tauri command）+ HTTP（SSE）；错误处理需要两套体系；请求 ID 难以统一 |
| **性能** | 🟢 优 | IPC 通信延迟极低（内存），但 SSE 仍需 HTTP |
| **前端代码差异** | 🔴 大 | 前端需要两套调用方式：`invoke()` + `fetch()`；类型安全需要额外适配层；`@shared/api-client` 需要同时封装两种协议 |
| **可测试性** | 🔴 差 | Tauri command 依赖 Tauri AppHandle，难以脱离 Tauri 进行纯 Rust 集成测试 |
| **插件友好** | 🔴 差 | 插件必须通过 Tauri IPC 调用，无法脱离 Tauri 环境；未来跨进程需要完全重构 |
| **与 spec 对齐** | 🔴 偏离 | spec.md §6.1 明确"构建 Axum Router → tokio::spawn 启动 Axum server"，方案 B 会大幅偏离 |

### 1.3 决策

**选择方案 A**，理由：

1. **spec 一致性**：spec.md §6.1 已明确定义 Axum 与 Tauri 共存策略，方案 B 会偏离 spec
2. **契约对齐**：contracts/ 四个文件全部基于 HTTP 端点设计（6 REST + 1 SSE），方案 B 需要重写所有契约
3. **ADR 合规**：ADR-002 明确"Axum 作为 HTTP 框架"，ADR-004 定义 API 前缀 `/api/v1/`，ADR-007 定义 SSE 事件流
4. **前端简化**：前端只维护一种通信方式（HTTP），`ApiClient` 门面模式统一封装
5. **可测试性**：后端可用 `axum_test` 或 `reqwest` 独立测试，不依赖 Tauri 上下文
6. **可扩展性**：未来支持远程 Web 访问或多进程架构时无需重构

**方案 B 的唯一优势**（IPC 延迟极低）在本项目中不构成关键差异——`127.0.0.1` HTTP 通信延迟 <1ms，且桌面应用无高并发需求。

---

## 2. 架构设计

### 2.1 启动流程（详细）

```
cargo tauri dev
  │
  ▼
src-tauri/src/main.rs::main()
  │
  ├─ 1. tracing_init::init()                    ← 日志系统就绪（最早初始化）
  │     ├─ tracing-subscriber (stdout: env-filter)
  │     └─ tracing-appender (file: logs/app.log.YYYY-MM-DD)
  │
  ├─ 2. AppConfig::load()                       ← figment 四层合并
  │     ├─ default → config.toml → env → cli
  │     └─ 解析 server.host:port / db.path / log.level
  │
  ├─ 3. SqlitePool::connect(config.db.path)     ← SQLite 连接池
  │     ├─ PRAGMA journal_mode=WAL
  │     ├─ PRAGMA foreign_keys=ON
  │     └─ 返回 SqlitePool（Arc 内部，Clone 轻量）
  │
  ├─ 4. sqlx::migrate!("db/migrations").run()   ← 全部 12 张表
  │     └─ 幂等执行（已存在的表跳过）
  │
  ├─ 5. PluginRegistry::new(pool.clone())       ← 扫描插件目录
  │     ├─ 遍历 src/plugins/*/manifest.json
  │     ├─ JSON Schema 校验
  │     ├─ platform_version 兼容性检查
  │     └─ INSERT/UPDATE plugin_registry 表
  │
  ├─ 6. AppState { pool, config, plugin_registry }
  │     ├─ plugin_registry: Arc<RwLock<PluginRegistry>>
  │     └─ AppState 实现 Clone
  │
  ├─ 7. build_router(state.clone())             ← Axum Router
  │     ├─ /api/v1/health
  │     ├─ /api/v1/plugins + 子路由
  │     ├─ /api/v1/events/plugin (SSE)
  │     ├─ Tower layers: CORS / Trace / Timeout / Limit
  │     └─ with_state(state)
  │
  ├─ 8. tokio::spawn(async {                    ← Axum server 在独立 task
  │       axum::serve(listener, router).await
  │     })
  │
  └─ 9. tauri::Builder::default()               ← Tauri 原有模板
        .setup(|app| { /* 注入 state */ })
        .run(tauri::generate_context!())
```

### 2.2 模块依赖图

```
config.rs ─────────────────────────────────────────────┐
   │                                                     │
   ▼                                                     │
db/pool.rs ──→ db/migrations/ (12 files)                │
   │                                                     │
   ├──→ services/plugin_registry.rs ──→ models/common.rs │
   │         │                               │           │
   │         └──→ api/plugins.rs ─────────────┤           │
   │                                          │           │
   ├──→ api/health.rs ────────────────────────┤           │
   │                                          │           │
   └──→ AppState ─────────────────────────────┤           │
                                              │           │
utils/error.rs ←──────────────────────────────┤           │
utils/tracing_init.rs ←───────────────────────┘           │
                                                          │
middleware/mod.rs (预留)                                   │
```

### 2.3 AppState 与 Axum 集成

```rust
// AppState 是整个应用的"胶水"，注入到 Axum Router
#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
    pub plugin_registry: Arc<RwLock<PluginRegistry>>,
}

// Handler 通过 axum::extract::State 获取
async fn health_check(
    State(state): State<AppState>,
) -> Result<ApiResponse<HealthCheckResponse>, AppError> {
    let db_connected = sqlx::query("SELECT 1").fetch_one(&state.pool).await.is_ok();
    // ...
}
```

### 2.4 前端组件树

> **组件映射**: 所有 UI 组件基于 shadcn/ui（React 19 + Tailwind 4），详见 spec.md §5.0.4 约定表。侧边栏使用 shadcn `<Sidebar>` block 组件（含 `<SidebarProvider>` / `<SidebarTrigger>` / `<SidebarContent>` / `<SidebarMenu>` / `<SidebarMenuItem>` / `<SidebarSeparator>`）。

```
<ThemeProvider>                            ← ★ 01 新增：next-themes 主题提供者
<App>                                     ← 00 已创建，01 扩展
├── <PluginContext.Provider>               ← ★ 01 新增：提供 pluginId 上下文
│   ├── <AppShell>                         ← 00 已创建
│   │   ├── [shadcn <Sidebar>]             ← 00 已创建（shadcn Sidebar block），01 扩展动态菜单
│   │   │   ├── <SidebarProvider>          ← 外层包裹
│   │   │   ├── <SidebarContent>
│   │   │   │   ├── <SidebarMenu>
│   │   │   │   │   ├── <SidebarMenuItem> [固定菜单项]  ← 00 已有
│   │   │   │   │   ├── <SidebarSeparator />            ← 分隔线
│   │   │   │   │   └── <SidebarMenuItem> [动态插件菜单] ← ★ 01 新增
│   │   │   │   └── ...
│   │   │   └── <SidebarTrigger />         ← 折叠/展开触发器
│   │   └── <main>
│   │       └── <Routes>
│   │           ├── <Route "/" → Home />
│   │           ├── <Route "/plugins" → PluginsPage />
│   │           │   └── <PluginManager />   ← ★ 01 新增（含 shadcn <Table>/<Switch>/<Input>/<Button>）
│   │           └── <Route "/plugins/:pluginId/*" → PluginPage />
│   │               └── <PluginOutlet />    ← ★ 01 新增（含 ErrorBoundary + Suspense）
│   └── <StatusBar />                      ← 00 已有，01 扩展连接状态
```

### 2.5 前端数据流

```
用户操作 → React Component
              │
              ├──→ usePlugin(id) ──→ ApiClient.get/post ──→ fetch()
              │         │                    │                 │
              │         │                    │    HTTP 127.0.0.1:18080
              │         │                    │                 │
              │         │                    ▼                 ▼
              │         │              ApiResponse<T>    Axum Router → Handler
              │         │                    │                 │
              │         └──→ pluginStore.updatePlugin()       │
              │                    │                           │
              │                    ▼                           │
              │              Sidebar 重渲染                    │
              │                                               │
              └──→ eventBus.on('plugin:enabled') ←── SSE ←── broadcast channel
                             │
                             ▼
                      pluginStore 更新 → 组件重渲染
```

### 2.6 设计系统同步

> 对应 spec.md §5.0「设计系统与组件规范」。本节汇总 spec 中定义的设计系统基础，确保 design.md 与 spec 一致。

**主题策略**（spec §5.0.1）:
- 默认主题：**Dark Mode (OLED)** — 深黑背景 `#020617`
- 实现方案：Tailwind `dark:` variant + shadcn `next-themes`（`<ThemeProvider>`）
- 切换方式：用户通过设置面板切换 dark/light/system
- 设计 Token 完整定义见 spec §5.0.1 表格（背景/卡片/边框/正文/CTA/主色/错误色 + 微光晕效果）
- `<ThemeProvider>` 包裹在 `App.tsx` 根层级（`enableSystem` + `defaultTheme="dark"`）

**字体规范**（spec §5.0.2）:
- 标题 (h1-h6)：**Fira Code** — `'Fira Code', monospace`（对应 Tailwind `fontFamily.mono`）
- 正文/UI 文案：**Fira Sans** — `'Fira Sans', sans-serif`（对应 Tailwind `fontFamily.sans`）
- 代码块/行内代码：**Fira Code**（同 `fontFamily.mono`）
- 加载方式：`@fontsource/fira-code` + `@fontsource/fira-sans`，在 `main.tsx` 中引入

**空态占位标准**（spec §5.0.3）:
- 统一模式：shadcn `<Card>` 容器 + 居中展示 + 插画/图标（lucide-react） + 标题 + 引导描述 + CTA 按钮（shadcn `<Button>`）
- 四个页面空态示例：Home（欢迎）、PluginManager（无插件时"暂无插件" + 扫描 CTA）、PluginPage 未启用（"插件未启用" + 前往管理 CTA）、PluginPage 无内容（"暂无内容"）
- 标题使用 `<h3>` + Fira Code，描述文案使用 `<p>` + Fira Sans + `text-slate-400`

**shadcn/ui 组件约定**（spec §5.0.4）:
| UI 元素 | shadcn 组件 | 关键用法 |
|---------|------------|---------|
| 侧边栏 | `<Sidebar>` block（含 Provider/Trigger/Content/Menu/MenuItem/Separator） | 01 扩展动态菜单项 |
| 数据表格 | `<Table>` + `<TableHeader>` + `<TableBody>` + `<TableRow>` + `<TableCell>` | PluginManager 插件列表 |
| 开关 | `<Switch>` | `checked` + `onCheckedChange`，用于启用/禁用 |
| 按钮 | `<Button>` | `variant` 支持 default/outline/ghost/destructive |
| 卡片 | `<Card>` + `<CardHeader>` + `<CardContent>` | 空态占位、详情面板 |
| 输入框 | `<Input>` | 搜索框等 |

---

## 3. 关键设计决策

### 3.1 Migration 文件组织

**决策**：12 个独立 SQL 文件（`001_assets.sql` ~ `012_system_settings.sql`），与 `schema.sql` 1:1 对应。

| 决策点 | 选择 | 原因 |
|--------|------|------|
| 文件粒度 | 每表一个文件 | SQLx `migrate!` 要求；便于版本控制和回滚 |
| DDL 来源 | 从 `schema.sql` 逐表复制 | Invariant 2: 1:1 一致 |
| WAL 模式 | `pool.rs` 中执行 `PRAGMA` | 非 migration 范围，属于连接池初始化 |
| FK 开关 | `pool.rs` 中执行 `PRAGMA foreign_keys=ON` | SQLite 每个连接都需设置 |

### 3.2 PluginRegistry 内存模型

```rust
pub struct PluginRegistry {
    pool: SqlitePool,
    // 内存缓存：避免每次 API 调用都查 DB
    plugins: HashMap<String, PluginInfo>,
    enabled_ids: HashSet<String>,
}

impl PluginRegistry {
    /// 启动时扫描 src/plugins/ 目录
    pub async fn scan(&mut self, plugin_dir: &Path) -> Result<ScanResult, AppError>;

    /// 启用插件（DB 更新 + 标签维度创建 + 事件广播）
    pub async fn enable(&mut self, id: &str) -> Result<PluginInfo, AppError>;

    /// 禁用插件（DB 更新 + 事件广播，不删数据）
    pub async fn disable(&mut self, id: &str) -> Result<PluginInfo, AppError>;

    /// 重新扫描（增量：对比 manifest version）
    pub async fn rescan(&mut self) -> Result<RescanResult, AppError>;
}
```

**并发保护**：`AppState.plugin_registry` 为 `Arc<RwLock<PluginRegistry>>`，写操作（enable/disable/rescan）获取写锁，读操作（list/get/dimensions）获取读锁。

### 3.3 事件广播机制

```
Rust 后端: tokio::sync::broadcast::channel(256)
  ├─ PluginRegistry::enable()  → tx.send(PluginEvent::Enabled { plugin_id })
  └─ PluginRegistry::disable() → tx.send(PluginEvent::Disabled { plugin_id })

SSE 桥接 (api/events.rs):
  ├─ 订阅 broadcast::rx
  ├─ 转换为 SSE 事件: "plugin:enabled" / "plugin:disabled"
  └─ 通过 axum::response::Sse 推送给前端

前端:
  ├─ EventSource('/api/v1/events/plugin')
  ├─ 解析 event.type → eventBus.emit(event.type, payload)
  └─ 组件通过 eventBus.on() 订阅
```

> **01 范围**：SSE 端点注册骨架 + heartbeat 每 30s。`plugin:enabled` / `plugin:disabled` 事件由 toggle handler 直接通过 broadcast channel 触发，SSE 桥接层在 01 实现基础版本。

### 3.4 前端动态路由方案

```typescript
// App.tsx (01 扩展 00)
import { usePluginStore, selectSidebarMenuItems } from '@shared/stores/pluginStore';

function App() {
  const sidebarItems = usePluginStore(selectSidebarMenuItems);

  return (
    <PluginContext.Provider>
      <AppShell sidebarExtraItems={sidebarItems}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/plugins" element={<PluginsPage />} />
          <Route path="/plugins/:pluginId/*" element={<PluginPage />} />
        </Routes>
      </AppShell>
    </PluginContext.Provider>
  );
}
```

> **01 范围**：路由占位。`PluginPage` 组件根据 `pluginId` 从 pluginStore 查找插件信息并渲染。实际的 `React.lazy` 动态加载插件组件留到后续 change（需要插件组件实际存在时）。

---

## 4. 文档影响清单

| 文档 | 影响 | 更新内容 |
|------|:--:|----------|
| `specs/spec.md` | 🟢 已对齐 | §5.0 新增设计系统与组件规范（主题/字体/空态/shadcn 约定）；§5.1/§5.2 ASCII 原型已标注 shadcn 组件名；design.md §2.6 已同步 |
| `docs/ARCHITECTURE.md` | 🟡 小改 | §1 标注后端模块实现状态（config/db/api/models/services/utils 已就绪） |
| `docs/scaffold-roadmap.md` | 🟡 小改 | §2 阶段 0.1/0.2/0.3 标记为 🟢 完成 |
| `docs/README.md` | 🟡 小改 | 01 状态从 🟡 proposal → 🟢 完成 |
| `docs/modules/00-plugin-system.md` | 🟢 不改 | 设计文档，代码实现后无需修改（可能补充实现注意事项） |
| `docs/modules/05-shared-module.md` | 🟢 不改 | 设计文档，同上 |
| `docs/modules/01-asset-management.md` ~ `docs/modules/07-comfyui-integration.md` | 🟢 不改 | 其余模块设计文档，01 仅创建对应表，不涉及模块逻辑 |
| `docs/prototypes/00-appshell.md` | 🟡 小改 | 标注 Sidebar 动态菜单 + PluginManager 原型实现状态 |
| `docs/test-plan/quality-gating.md` | 🟡 小改 | 01 测试覆盖数据（Rust 5 集成测试 + 前端 8 测试文件）纳入门禁统计 |
| `docs/test-plan/pitfalls.md` | 🟢 不改 | 01 骨架阶段无新增坑点（如有则追加） |
| `docs/test-plan/README.md` | 🟡 小改 | 测试策略概述中补充 01 测试分层（G1/G2/G3/G5）状态 |
| `docs/specs/.state-card.md` | 🟡 小改 | 01 进度更新（如有全局状态卡） |
| `.state-card.md`（01 自身） | 🔴 必须 | 阶段 4/8 → plan，记录 design.md + tasks.md 产出 |

---

## 5. TDD 流程设计

### 5.1 测试分层

```
G1 (单元测试):
  ├─ AppError 四级分类 → HTTP 状态码映射
  ├─ ApiResponse<T> 序列化/反序列化
  └─ PluginRegistry 扫描/启用/禁用逻辑

G2 (集成测试):
  ├─ Health API: 200 ok + degraded
  ├─ Plugin API: CRUD + toggle + dimensions + rescan
  └─ Migration: 12 表存在 + 幂等 + WAL + FK

G3 (前端测试) — **铁律 12：每个 .tsx/.ts 组件对应 __tests__/ 非空测试文件**:
  ├─ ApiClient: GET/POST + 错误处理 + timeout + X-Plugin-ID (≥ 9 test cases)
  ├─ EventBus: on/off/emit + 错误隔离 (≥ 6 test cases)
  ├─ pluginStore: setPlugins/updatePlugin/selectors (≥ 4 test cases)
  ├─ layoutStore: sidebar/bottomPanel 状态切换 (≥ 2 test cases)
  ├─ useHealth: loading/success/error 状态 (≥ 2 test cases)
  ├─ usePlugin: fetch/toggle (≥ 2 test cases)
  ├─ PluginManager: 渲染 + 空态 (≥ 2 test cases)
  └─ Sidebar: 固定菜单 + 动态插件菜单渲染 (≥ 2 test cases)
  **门禁**: ≥ 8 个前端测试文件，每个 ≥ 2 test cases

G5 (契约测试):
  ├─ schema.sql ↔ migrations/ 1:1 对比
  └─ PluginDetail.manifest_json 非 null 验证
```

### 5.2 实现顺序（TDD）

每个模块按 "先写测试 → 确认失败 → 实现 → 测试通过" 的顺序：

1. **基础设施层**（无 API 依赖，可并行）：
   - `utils/error.rs` → 单元测试 → 实现
   - `models/common.rs` → 序列化测试 → 实现
   - `config.rs` → 单元测试 → 实现
   - `utils/tracing_init.rs` → 手动验证 → 实现

2. **数据库层**（依赖 1）：
   - `db/migrations/` → 契约测试（表存在） → 复制 DDL
   - `db/pool.rs` → 集成测试（WAL/FK） → 实现

3. **服务层**（依赖 2）：
   - `services/plugin_registry.rs` → 单元测试 → 实现
   - `api/health.rs` → 集成测试 → 实现
   - `api/plugins.rs` → 集成测试 → 实现
   - `api/events.rs`（SSE） → 集成测试 → 实现

4. **前端共享模块**（依赖 3，后端可用后）— **铁律 12：每个模块先写测试**：
   - `types/` → TS 编译检查 → 实现
   - `api-client.ts` → 先写 `__tests__/api-client.contract.test.ts`（9 个测试）→ 确认失败 → 实现
   - `events.ts` → 先写 `__tests__/events.contract.test.ts`（6 个测试）→ 确认失败 → 实现
   - `stores/layoutStore.ts` → 先写 `__tests__/layoutStore.contract.test.ts`（≥ 2 个测试）→ 确认失败 → 实现
   - `stores/pluginStore.ts` → 先写 `__tests__/pluginStore.contract.test.ts`（4 个测试）→ 确认失败 → 实现
   - `hooks/useHealth.ts` → 先写 `__tests__/useHealth.contract.test.ts`（≥ 2 个测试）→ 确认失败 → 实现
   - `hooks/usePlugin.ts` → 先写 `__tests__/usePlugin.contract.test.ts`（≥ 2 个测试）→ 确认失败 → 实现

5. **前端组件**（依赖 4）— **铁律 12：每个组件先写测试**：
   - `PluginManager.tsx` → 先写 `__tests__/PluginManager.test.tsx`（≥ 2 个测试：渲染 + 空态）→ 确认失败 → 实现
   - `PluginOutlet.tsx` → 手动验证 → 实现
   - `Sidebar.tsx` 扩展 → 先写 `__tests__/Sidebar.test.tsx`（≥ 2 个测试：固定菜单 + 动态菜单）→ 确认失败 → 实现

6. **集成联调**（依赖 5）：
   - `main.rs` / `lib.rs` 扩展 → E2E 验证
   - `App.tsx` 扩展 → E2E 验证

---

## 6. 边界情况处理

| 场景 | 设计决策 |
|------|----------|
| `src/plugins/` 不存在 | PluginRegistry 创建空目录，返回空列表，不报错 |
| manifest.json 格式错误 | 跳过该插件，记录 WARNING 日志，status=error |
| platform_version 不兼容 | 跳过启用，status=incompatible |
| 数据库文件损坏 | `sqlx::migrate!` 失败 → AppError::Critical → 应用启动失败 |
| 端口 18080 被占用 | Axum 监听地址从 `AppConfig.server.host:port` 读取（默认 `127.0.0.1:18080`）→ 用户通过 `config.toml` 或 `APP_SERVER__PORT` 环境变量修改端口；代码中不硬编码地址字面量（Invariant 4） |
| 前端 ApiClient 调后端失败 | 抛出 ApiRequestError，含 requestId 用于日志关联 |
| Axum server panic | tokio::spawn 隔离，不影响 Tauri 窗口（但后端不可用） |
| 并发 toggle 同一插件 | RwLock 写锁串行化，第二次操作返回 409 |

---

## 7. 与 00-base-prepare 的集成点

| 00 产出 | 01 集成方式 |
|---------|------------|
| `src-tauri/src/main.rs` | 在 Tauri Builder 的 `setup` hook 中添加步骤 1-8（见 §2.1），不删除原有代码 |
| `src-tauri/src/lib.rs` | 添加 `AppState` / `AppConfig` 类型导出，保留 `run()` 函数签名 |
| `src-tauri/Cargo.toml` | 添加 axum/sqlx/figment/tracing/thiserror/tower-http 等依赖 |
| `src/App.tsx` | 扩展路由 + PluginContext Provider + 动态插件路由 |
| `src/components/layout/Sidebar.tsx` | 扩展：读取 pluginStore 渲染动态菜单项 |
| `src/components/layout/StatusBar.tsx` | 扩展：显示插件计数 + 连接状态 |

---

## 8. 参考文档

| 文档 | 涉及内容 |
|------|----------|
| [spec.md](specs/spec.md) | §3 BDD 场景 · §4 Invariants · §6 实现决策 · §7 数据流图 |
| [proposal.md](proposal.md) | 9 In Scope · 9 Non-Goals |
| [domain-models.md](contracts/domain-models.md) | 8 个领域模型定义 |
| [api-contracts.md](contracts/api-contracts.md) | 6 REST + 1 SSE 端点 |
| [frontend-contracts.md](contracts/frontend-contracts.md) | ApiClient/EventBus/Zustand/Hooks |
| [contract-test-skeleton.md](contracts/contract-test-skeleton.md) | Rust + 前端测试骨架 |
| [ARCHITECTURE.md](../../../ARCHITECTURE.md) | 架构全景 |
| [adr.md](../../../adr.md) | ADR-001/002/003/004/005/006/008/015 |
| [schema.sql](../../../contracts/schema.sql) | 12 张表 DDL |
| [scaffold-roadmap.md](../../../scaffold-roadmap.md) | 阶段 0 详细任务 + 依赖清单 |
