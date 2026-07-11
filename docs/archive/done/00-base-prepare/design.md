# Design: 00-base-prepare — 项目最小初始化

> **变更编号**: 00  
> **阶段**: plan  
> **日期**: 2026-07-05  
> **父文档**: [proposal.md](proposal.md) | [spec.md](specs/spec.md)  
> **框架**: fullstack4traev7 V7

---

## 1. 方案对比

proposal 给出两个候选方案，本节展开详细对比。

### 方案 A: `npm create tauri-app` → 临时目录 → 迁移（推荐）

**操作流程**（PowerShell）:

```powershell
# Step 1: 在临时目录创建 Tauri 项目
$tmp = "$env:TEMP\tauri-init-" + (Get-Random)
npm create tauri-app@latest aigc-media-hub -- --template react-ts --directory $tmp

# Step 2: 移动生成的文件到当前目录
Move-Item "$tmp\*" . -Force
Move-Item "$tmp\.*" . -Force  # 含 .gitignore

# Step 3: 删除临时目录
Remove-Item $tmp -Recurse -Force
```

**优点**:

| 维度 | 说明 |
|------|------|
| 完整性 | Tauri 官方模板包含 `Cargo.toml`、`tauri.conf.json`、`build.rs`、`main.rs`、`lib.rs`、`icons/`、`package.json`、`vite.config.ts`、`tsconfig.json`、`tsconfig.node.json`、`index.html` — 零遗漏 |
| 版本匹配 | 模板自动使用与 `npm create tauri-app@latest` 匹配的 Tauri v2 版本，`tauri.conf.json` 中 identifier/security 等字段默认正确 |
| 业界实践 | Tauri 官方唯一推荐创建方式，后续升级有明确路径（`cargo install tauri-cli --version "^2"`） |
| 低风险 | 模板已在数万项目中验证，`cargo tauri dev` 直接可用 |

**缺点**:

| 维度 | 说明 |
|------|------|
| 文件冲突 | 需手动合并 `.gitignore`（项目已有 84 行完整版本 vs 模板默认简版） |
| 目录覆盖 | `Move-Item` 可能覆盖已存在的 `docs/`，需先排除或后恢复 |
| Windows 兼容 | `Move-Item "$tmp\.*"` 在 PowerShell 中行为需验证 |

### 方案 B: 手动创建所有工程文件

**操作流程**: 逐个手写 `package.json`、`Cargo.toml`、`tauri.conf.json`、`build.rs`、`vite.config.ts`、`tsconfig.json`、`tsconfig.node.json`、`index.html`、`src-tauri/src/main.rs`、`src-tauri/src/lib.rs`、`src/main.tsx`、`src/App.tsx`、`src/index.css`。

**优点**:

| 维度 | 说明 |
|------|------|
| 完全可控 | 不依赖 `npm create` 的交互行为，不会产生意外文件 |
| 无冲突 | 从头创建，不会覆盖已有 `docs/`、`.gitignore`、`AGENTS.md`、`.codebuddy/` |
| 理解深度 | 手动创建能确保对每个文件的用途有充分理解 |

**缺点**:

| 维度 | 说明 |
|------|------|
| 易遗漏 | `tauri.conf.json` 有 40+ 字段，`build.rs` 的 `tauri_build::build()` 调用容易忘记 |
| 版本不对齐 | 手写的 `Cargo.toml` 依赖版本可能与 Tauri v2 要求不匹配，需对照 Tauri 官方文档逐一确认 |
| 模板细节 | 如 `icons/` 目录、`capabilities/default.json`、Tauri 2 的 security 配置等非核心但必要的文件容易遗漏 |
| 耗时长 | 手工创建 15+ 个文件，预估 1-2 小时 |

### 对比总结

| 维度 | 方案 A（模板迁移） | 方案 B（手动创建） |
|------|-------------------|-------------------|
| 文件完整性 | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| 版本匹配 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| 冲突风险 | ⭐⭐⭐（需处理 .gitignore） | ⭐⭐⭐⭐⭐ |
| 操作复杂度 | ⭐⭐⭐⭐ | ⭐⭐ |
| 业界对齐 | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| 可维护性 | ⭐⭐⭐⭐⭐（后续升级路径明确） | ⭐⭐⭐ |

### 推荐: 方案 A + 安全迁移脚本

**理由**:

1. Tauri 官方模板是最可靠的起点，手动创建 15+ 文件的时间成本和遗漏风险远超迁移脚本的一次性成本
2. 冲突仅涉及 `.gitignore` 一个文件（已有版本覆盖模板版本即可），`docs/` 不会受影响（`npm create tauri-app` 不生成 `docs/` 目录）
3. 采用**安全迁移**而非直接 `Move-Item`：先列出模板生成的文件清单 → 逐个复制（遇冲突则跳过） → 手动处理 `.gitignore`

**安全迁移策略**:

```powershell
# 仅复制 Tauri 模板生成的文件，跳过已存在的 docs/、AGENTS.md 等
# 具体步骤：
# 1. npm create tauri-app → 临时目录
# 2. 对比临时目录 vs 当前目录 → 生成差异清单
# 3. 逐个复制新文件，已有文件报告冲突
# 4. .gitignore: 保留现有版本（更完整），追加模板独有的条目
```

---

## 2. 文档影响清单

实现完成后，以下文档可能需要更新：

| 文档 | 影响类型 | 说明 |
|------|----------|------|
| `AGENTS.md` §3 | **需更新** | "首次开发启动"命令已验证，可能需要微调实际执行的命令 |
| `docs/scaffold-roadmap.md` §1 | **需更新** | 初始化命令已验证，标注为"已完成"，附实际使用的命令 |
| `docs/CONTRIBUTING.md` §2.3 | **需更新** | "一键启动"中 `pnpm install` 可能需要改为 `npm install`（取决于模板默认包管理器） |
| `docs/ARCHITECTURE.md` | **无需更新** | 此变更不涉及架构变更 |
| `docs/adr.md` | **无需更新** | 无新决策产生 |
| `docs/contracts/schema.sql` | **无需更新** | 此变更不涉及数据库 |
| `package.json` (新增) | **已生成** | 实现阶段产物，非文档 |
| `src-tauri/Cargo.toml` (新增) | **已生成** | 实现阶段产物，非文档 |

> **注意**: 文档同步（doc-updater）在 review 阶段完成后执行，不在 plan 阶段承诺。

---

## 3. 实施计划

按 proposal 的 P1-P8 拆解，严格遵循 spec 的 4 个不变量（I1-I4）。

### P1: Tauri 项目创建（方案 A 安全迁移）

**目标**: 在当前目录生成 Tauri v2 + React-TS 模板的所有工程文件。

**步骤**:

1. 在 `$env:TEMP` 下执行 `npm create tauri-app@latest`
2. 列出模板生成的所有文件
3. 逐个复制到当前目录：
   - **新文件**（当前目录不存在）→ 直接复制
   - **已存在文件**（`.gitignore`）→ 保留现有，追加模板独有条目
   - **已存在目录**（`docs/`）→ 跳过（模板不生成此目录，天然安全）
4. 删除临时目录

**不变量检查**: I4（项目根目录干净）— 确认无意外文件。

### P2: 前端依赖安装

**目标**: 安装 React Router、Zustand、TanStack Query、Lucide React。

**命令**:

```powershell
npm install react-router-dom zustand @tanstack/react-query lucide-react
```

**验证**: `node_modules/` 包含上述包，`package.json` 的 `dependencies` 字段已更新。

**注意**: 依赖版本参照 `scaffold-roadmap.md §0`：
- `react-router-dom@^7`
- `zustand@^5`
- `@tanstack/react-query@^5`
- `lucide-react@^0.400`

### P3: Tailwind CSS v4 配置

**目标**: 配置 `@tailwindcss/vite` 插件 + 全局 CSS 入口。

**步骤**:

1. 安装：`npm install -D tailwindcss @tailwindcss/vite`
2. 修改 `vite.config.ts`：添加 `tailwindcss()` 插件
3. 创建/修改 `src/index.css`：添加 `@import "tailwindcss";`

**Tailwind v4 注意事项**（相比 v3 的差异）:

- v4 使用 `@import "tailwindcss"` 而非 v3 的 `@tailwind base/components/utilities`
- v4 通过 CSS-first 配置，无需 `tailwind.config.js`
- `@tailwindcss/vite` 替代了 PostCSS 插件

### P4: shadcn/ui 初始化

**目标**: 初始化 shadcn/ui + 添加 14 个基础组件。

**命令**:

```powershell
npx shadcn@latest init -d
npx shadcn@latest add button card dialog input label separator sheet skeleton table tabs textarea toast tooltip
```

**交互选项**（spec §7 边界情况）:

| 提示 | 选择 |
|------|------|
| TypeScript | yes |
| Style | Default |
| Base color | Neutral |
| CSS variables | yes |

**产物**: `components.json`（项目根目录）+ `src/components/ui/`（14 个组件文件）。

**shadcn + Tailwind v4 兼容性**: shadcn/ui 已支持 Tailwind v4。`components.json` 中 `tailwind.config` 相关字段可能需要调整。

### P5: Vite 配置验证

**目标**: 确认 `npm run dev` 可启动前端开发服务器。

**验证**:

1. 执行 `npm run dev`
2. 浏览器打开 `http://localhost:1420`
3. 确认 Vite 默认欢迎页渲染（此时尚未替换 App.tsx）

### P6: 最小前端骨架（AppShell 布局）

**目标**: 实现 spec §2.4 的组件树 + ASCII 原型。

**创建文件**:

| 文件 | 内容 | 行数上限 |
|------|------|---------|
| `src/main.tsx` | `ReactDOM.createRoot` + `BrowserRouter` | ~15 |
| `src/App.tsx` | `<Routes>` 配置（6 个路由 + AppShell layout route） | ~30 |
| `src/index.css` | Tailwind `@import` + 全局样式（替换 P3 创建的） | ~10 |
| `src/components/layout/AppShell.tsx` | flex-col h-screen → TitleBar + flex-1(Sidebar+main/Outlet) + StatusBar | ~20 |
| `src/components/layout/Sidebar.tsx` | w-64 侧边栏，6 个 `<Link>` 导航项，`useLocation` 高亮当前 | ~40 |
| `src/components/layout/TitleBar.tsx` | h-11 顶栏，6 个 `<Link>` 标签 | ~25 |
| `src/components/layout/StatusBar.tsx` | h-7 底栏，"就绪"文本 | ~10 |
| `src/pages/HomePage.tsx` | 标题 + "欢迎使用" + shadcn Button | ~20 |
| `src/pages/AssetsPage.tsx` | 标题 + shadcn Card 占位 | ~15 |
| `src/pages/AIServicesPage.tsx` | 标题 + shadcn Card 占位 | ~15 |
| `src/pages/TasksPage.tsx` | 标题 + shadcn Card 占位 | ~15 |
| `src/pages/TagsPage.tsx` | 标题 + shadcn Card 占位 | ~15 |
| `src/pages/PluginsPage.tsx` | 标题 + shadcn Card 占位 | ~15 |

**不变量检查**:

- I1: `src-tauri/src/` 不新增任何 Rust 文件，仅模板默认
- I2: 无 `fetch`/`axios`/`useQuery`/`useMutation` 调用
- I3: 每个页面组件 ≤ 30 行 JSX（标题 + 描述 + 1 个 Card/Button）
- I4: 根目录仅增加 `components.json`（shadcn 配置）

**关键实现细节**:

- Sidebar 使用 `react-router-dom` 的 `<NavLink>` 实现 `active` 高亮
- 所有页面仅含静态占位内容
- 不实现 Zustand store（可安装但留空）
- 404 路由：添加 `path="*"` 重定向到 `/`

### P7: 项目目录结构

**目标**: 确认目录结构与 spec §5 一致。

此任务为检查型任务，在 P1-P6 完成后执行：

1. 确认 `src/components/layout/` 含 4 个组件
2. 确认 `src/pages/` 含 6 个页面
3. 确认 `src-tauri/` 结构与 Tauri 模板一致
4. 确认根目录无多余文件

### P8: Tauri 集成验证

**目标**: `cargo tauri dev` 能启动桌面窗口。

**前提**:

- Windows: WebView2 Runtime 已安装（Win11 自带，Win10 需手动安装）
- Rust 工具链: `rustc` + `cargo` 已安装
- `tauri.conf.json` 中 `devUrl` 指向 `http://localhost:1420`

**验证**:

1. 执行 `cargo tauri dev`
2. 桌面窗口打开，显示 AppShell 布局
3. 窗口标题为 "AIGC Media Hub"
4. 路由切换在桌面窗口中正常

---

## 4. 技术风险与缓解

| 风险 | 可能性 | 影响 | 缓解措施 |
|------|--------|------|----------|
| `npm create tauri-app` 在 Windows PowerShell 中 `--directory` 参数行为异常 | 中 | 阻塞 P1 | 不使用 `--directory`，手动 `cd` 到临时目录执行；或在临时目录执行后手动迁移 |
| Tailwind v4 + shadcn/ui 兼容性 | 低 | P3-P4 受阻 | 锁定 shadcn 最新版（已声明支持 v4）；如遇问题，降级到 Tailwind v3 + PostCSS |
| 已有 `.gitignore` 与模板冲突 | 高 | P1 需手动处理 | 方案 A 安全迁移：保留现有 `.gitignore`（更完整），对比追加模板独有条目 |
| Tauri 首次编译耗时长（下载 Rust 依赖） | 高 | P8 验证需等待 | 非阻塞，正常等待；预计首次 3-8 分钟 |
| Windows WebView2 未安装 | 低 | P8 受阻 | Tauri v2 自动下载安装 WebView2；Win11 系统自带 |
| PowerShell `Move-Item` 对隐藏文件行为不一致 | 中 | P1 文件迁移 | 使用 `Get-ChildItem -Force` + 逐个复制替代批量 Move-Item |
| `npm create tauri-app` 生成的包管理器是 pnpm 但项目用 npm | 低 | P2 需统一 | 按模板默认，不强制切换；若为 pnpm 则用 pnpm 安装后续依赖 |

---

## 5. 关键决策记录

| 决策点 | 选择 | 依据 |
|--------|------|------|
| 项目创建方案 | 方案 A（模板迁移 + 安全策略） | 完整性 + 业界对齐，冲突可控 |
| 包管理器 | 跟随 `npm create tauri-app` 默认 | 减少不必要的迁移摩擦 |
| Tailwind 版本 | v4（`@tailwindcss/vite`） | ADR-021 要求 OKLCH，v4 原生支持 |
| 路由方案 | React Router v7 `<BrowserRouter>` + layout route | ADR-005 |
| `.gitignore` 冲突 | 保留现有版本，追加模板独有 | 现有版本更完整（84 行 vs 模板 ~30 行） |
| shadcn 组件范围 | 14 个（proposal P4 清单） | 覆盖后续变更 UI 基础需求 |
| AppShell 实现方式 | flex 布局 + `<Outlet />` | spec §2.4 组件树 |
| 页面占位实现 | 每页面 < 30 行 JSX，仅标题 + 1 个 shadcn 组件 | spec I3 不变量 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-05 | 初始 design.md 创建 — 方案对比 + 实施计划 + 风险分析 |
