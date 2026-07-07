# Tasks: 00-base-prepare — 项目最小初始化

> **变更编号**: 00  
> **阶段**: plan  
> **日期**: 2026-07-05  
> **父文档**: [design.md](design.md) | [spec.md](specs/spec.md)  
> **预估总工时**: 3-5 小时  
> **框架**: fullstack4traev7 V7

---

## 任务总览

| # | 任务 | 对应 P | 预估 | 依赖 | spec 场景 |
|---|------|--------|------|------|-----------|
| T1 | Tauri 项目创建（方案 A 安全迁移） | P1 | 30min | — | 场景 3 |
| T2 | 前端依赖安装 | P2 | 10min | T1 | 场景 1 |
| T3 | Tailwind CSS v4 配置 | P3 | 15min | T1 | 场景 1 |
| T4 | shadcn/ui 初始化 + 组件添加 | P4 | 15min | T3 | 场景 4 |
| T5 | Vite 配置验证 | P5 | 10min | T1-T4 | 场景 1 |
| T6 | AppShell 布局 + 路由骨架 | P6 | 60min | T5 | 场景 1, 2 |
| T7 | 目录结构验证 | P7 | 10min | T1-T6 | 场景 5 |
| T8 | Tauri 集成验证 | P8 | 20min | T1-T7 | 场景 3, 5 |
| T9 | 构建检查（cargo check + tsc） | — | 10min | T1-T8 | 场景 5 |
| T10 | 清理与收尾 | — | 10min | T9 | 全部 |

> **注意**: 此变更**零 Rust 业务代码、零数据库操作**。`src-tauri/src/` 仅保留 Tauri 模板默认内容。

---

## T1: Tauri 项目创建（方案 A 安全迁移）

**对应**: P1 | **预估**: 30min | **依赖**: 无  
**Spec 场景**: 场景 3（Tauri 桌面窗口）  
**不变量**: I1（零 Rust 业务代码）、I4（项目根目录干净）

### 步骤

```powershell
# 1. 创建临时目录
$tmp = Join-Path $env:TEMP "tauri-init-$(Get-Random)"
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

# 2. 在临时目录执行 Tauri 脚手架
Push-Location $tmp
npm create tauri-app@latest aigc-media-hub -- --template react-ts
Pop-Location

# 3. 列出模板生成的文件（排除 node_modules）
Get-ChildItem "$tmp\aigc-media-hub" -Force | Where-Object { $_.Name -ne 'node_modules' }

# 4. 安全迁移：逐个复制，跳过已存在文件
$src = "$tmp\aigc-media-hub"
$dst = "d:\workspace\ai-dev\AIGCMediaDesktop"

# 复制所有非隐藏文件/目录（跳过已存在的）
Get-ChildItem $src -File | ForEach-Object {
    $target = Join-Path $dst $_.Name
    if (-not (Test-Path $target)) {
        Copy-Item $_.FullName $target
        Write-Host "  COPY: $($_.Name)"
    } else {
        Write-Host "  SKIP (exists): $($_.Name)"
    }
}

# 复制目录（跳过已存在的 docs/、.codebuddy/ 等）
Get-ChildItem $src -Directory | ForEach-Object {
    $target = Join-Path $dst $_.Name
    if (-not (Test-Path $target)) {
        Copy-Item $_.FullName $target -Recurse
        Write-Host "  COPY DIR: $($_.Name)/"
    } else {
        Write-Host "  SKIP DIR (exists): $($_.Name)/"
    }
}

# 5. 处理 .gitignore：保留现有版本，追加模板独有条目
# 对比两版 .gitignore，仅追加当前版本缺失的条目

# 6. 清理临时目录
Remove-Item $tmp -Recurse -Force
```

### 验证

- [ ] `package.json` 存在于项目根目录
- [ ] `src-tauri/Cargo.toml` 存在
- [ ] `src-tauri/tauri.conf.json` 存在
- [ ] `src-tauri/build.rs` 存在
- [ ] `src-tauri/src/main.rs` 存在（Tauri 默认入口）
- [ ] `src-tauri/src/lib.rs` 存在
- [ ] `vite.config.ts` 存在
- [ ] `index.html` 存在
- [ ] `.gitignore` 保留原有内容 + 模板条目
- [ ] `docs/` 目录未被覆盖
- [ ] `AGENTS.md` 未被覆盖
- [ ] `.codebuddy/` 未被覆盖

### 风险

- `npm create tauri-app` 可能需要交互输入（如包管理器选择），注意使用 `--` 传递参数
- 若 `--template react-ts` 不生效，手动选择 React + TypeScript

---

## T2: 前端依赖安装

**对应**: P2 | **预估**: 10min | **依赖**: T1  
**Spec 场景**: 场景 1（首次启动看到 AppShell）  
**不变量**: I2（无数据获取逻辑）

### 命令

```powershell
npm install react-router-dom@^7 zustand@^5 @tanstack/react-query@^5 lucide-react@^0.400
```

### 验证

- [ ] `npm install` 零 error
- [ ] `node_modules/react-router-dom` 存在
- [ ] `node_modules/zustand` 存在
- [ ] `node_modules/@tanstack/react-query` 存在
- [ ] `node_modules/lucide-react` 存在
- [ ] `package.json` `dependencies` 包含上述 4 个包

### 注意

- 不安装 vitest 等测试依赖（此变更不涉及测试）
- `@tanstack/react-query` 仅安装，不在代码中使用（I2 不变量）

---

## T3: Tailwind CSS v4 配置

**对应**: P3 | **预估**: 15min | **依赖**: T1  
**Spec 场景**: 场景 1（AppShell 样式生效）  
**不变量**: 无

### 命令

```powershell
npm install -D tailwindcss @tailwindcss/vite
```

### 文件修改

**`vite.config.ts`** — 添加 Tailwind 插件:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // ... 其余 Tauri 模板默认配置保持不变
});
```

**`src/index.css`** — 替换为 Tailwind v4 入口:

```css
@import "tailwindcss";
```

### 验证

- [ ] `vite.config.ts` 中 `tailwindcss()` 插件已添加
- [ ] `src/index.css` 首行为 `@import "tailwindcss";`
- [ ] 无 `tailwind.config.js` 文件（v4 不需要）
- [ ] `npm run dev` 启动无 CSS 相关错误

### 注意

- Tailwind v4 不需要 `tailwind.config.js` 或 `postcss.config.js`
- 如果 shadcn init 自动创建了 `tailwind.config.js`，可以删除

---

## T4: shadcn/ui 初始化 + 组件添加

**对应**: P4 | **预估**: 15min | **依赖**: T3  
**Spec 场景**: 场景 4（shadcn 组件渲染验证）  
**不变量**: 无

### 命令

```powershell
# 初始化 shadcn/ui（使用默认选项）
npx shadcn@latest init -d

# 添加 14 个基础组件
npx shadcn@latest add button card dialog input label separator sheet skeleton table tabs textarea toast tooltip
```

### 交互选项（若 `-d` 不生效，手动选择）

| 提示 | 选择 |
|------|------|
| Which style? | Default |
| Which base color? | Neutral |
| CSS variables for theming? | Yes |

### 验证

- [ ] `components.json` 存在于项目根目录
- [ ] `src/components/ui/` 目录包含 14 个组件文件
- [ ] `src/components/ui/button.tsx` 存在
- [ ] `src/components/ui/card.tsx` 存在
- [ ] 各组件文件可正常 import（无 TypeScript 错误）

### 注意

- shadcn/ui 的 `utils.ts` 会被自动创建（通常在 `src/lib/utils.ts`）
- 确认 `components.json` 中 `tailwind.config` 配置与 v4 兼容

---

## T5: Vite 配置验证

**对应**: P5 | **预估**: 10min | **依赖**: T1-T4  
**Spec 场景**: 场景 1（首次启动）  
**不变量**: 无

### 步骤

```powershell
npm run dev
```

### 验证

- [ ] Vite dev server 启动成功（默认 `http://localhost:1420`）
- [ ] 浏览器可打开页面
- [ ] 控制台无红色错误
- [ ] 页面至少显示 Tauri 默认模板内容（此时尚未替换为 AppShell）
- [ ] HMR 热更新正常工作（修改 App.tsx 保存后页面自动刷新）

### 注意

- 如果 Tauri 模板默认端口不是 1420，记录实际端口
- 确保 `tauri.conf.json` 中 `devUrl` 与实际端口一致

---

## T6: AppShell 布局 + 路由骨架

**对应**: P6 | **预估**: 60min | **依赖**: T5  
**Spec 场景**: 场景 1（AppShell 布局）、场景 2（路由切换）  
**不变量**: I1（零 Rust 代码）、I2（无数据获取）、I3（每页面 < 30 行 JSX）、I4（根目录干净）

### 创建文件清单

| # | 文件 | 职责 | 关键依赖 | 行数上限 |
|---|------|------|----------|---------|
| T6.1 | `src/main.tsx` | React 入口 + BrowserRouter | react-router-dom | ~15 |
| T6.2 | `src/App.tsx` | 路由配置 | react-router-dom | ~30 |
| T6.3 | `src/index.css` | Tailwind 入口（覆盖 T3 版本） | — | ~10 |
| T6.4 | `src/components/layout/AppShell.tsx` | 顶层 flex 布局容器 | react-router-dom (Outlet) | ~20 |
| T6.5 | `src/components/layout/Sidebar.tsx` | 侧边栏导航（NavLink + 高亮） | react-router-dom, lucide-react | ~40 |
| T6.6 | `src/components/layout/TitleBar.tsx` | 顶栏导航标签 | react-router-dom | ~25 |
| T6.7 | `src/components/layout/StatusBar.tsx` | 底栏状态 | — | ~10 |
| T6.8 | `src/pages/HomePage.tsx` | 首页占位 + Button | shadcn Button | ~20 |
| T6.9 | `src/pages/AssetsPage.tsx` | 资产页占位 + Card | shadcn Card | ~15 |
| T6.10 | `src/pages/AIServicesPage.tsx` | AI 服务页占位 + Card | shadcn Card | ~15 |
| T6.11 | `src/pages/TasksPage.tsx` | 任务页占位 + Card | shadcn Card | ~15 |
| T6.12 | `src/pages/TagsPage.tsx` | 标签页占位 + Card | shadcn Card | ~15 |
| T6.13 | `src/pages/PluginsPage.tsx` | 插件页占位 + Card | shadcn Card | ~15 |

### T6.1: `src/main.tsx`

```typescript
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
```

### T6.2: `src/App.tsx`

```typescript
import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import HomePage from "./pages/HomePage";
import AssetsPage from "./pages/AssetsPage";
import AIServicesPage from "./pages/AIServicesPage";
import TasksPage from "./pages/TasksPage";
import TagsPage from "./pages/TagsPage";
import PluginsPage from "./pages/PluginsPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/assets" element={<AssetsPage />} />
        <Route path="/ai-services" element={<AIServicesPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/tags" element={<TagsPage />} />
        <Route path="/plugins" element={<PluginsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
```

### T6.3: `src/index.css`

```css
@import "tailwindcss";
```

### T6.4: `src/components/layout/AppShell.tsx`

```typescript
import { Outlet } from "react-router-dom";
import TitleBar from "./TitleBar";
import Sidebar from "./Sidebar";
import StatusBar from "./StatusBar";

export default function AppShell() {
  return (
    <div className="flex flex-col h-screen bg-background text-foreground">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
      <StatusBar />
    </div>
  );
}
```

### T6.5: `src/components/layout/Sidebar.tsx`

```typescript
import { NavLink } from "react-router-dom";
import { Home, Package, Bot, ListTodo, Tags, Plug } from "lucide-react";

const navItems = [
  { to: "/", label: "首页", icon: Home },
  { to: "/assets", label: "资产", icon: Package },
  { to: "/ai-services", label: "AI服务", icon: Bot },
  { to: "/tasks", label: "任务", icon: ListTodo },
  { to: "/tags", label: "标签", icon: Tags },
  { to: "/plugins", label: "插件", icon: Plug },
];

export default function Sidebar() {
  return (
    <aside className="w-64 border-r border-border bg-card flex flex-col">
      <nav className="flex flex-col gap-1 p-3">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                isActive
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`
            }
          >
            <Icon className="w-4 h-4" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
```

### T6.6: `src/components/layout/TitleBar.tsx`

```typescript
import { NavLink } from "react-router-dom";

const tabs = [
  { to: "/", label: "首页" },
  { to: "/assets", label: "资产" },
  { to: "/ai-services", label: "AI服务" },
  { to: "/tasks", label: "任务" },
  { to: "/tags", label: "标签" },
  { to: "/plugins", label: "插件" },
];

export default function TitleBar() {
  return (
    <header className="h-11 border-b border-border bg-card flex items-center px-4 gap-1">
      <span className="font-semibold text-sm mr-4">AIGC Media Hub</span>
      <nav className="flex items-center gap-1">
        {tabs.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `px-3 py-1 rounded text-xs transition-colors ${
                isActive
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-accent"
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
```

### T6.7: `src/components/layout/StatusBar.tsx`

```typescript
export default function StatusBar() {
  return (
    <footer className="h-7 border-t border-border bg-card flex items-center px-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
        就绪
      </span>
      <span className="ml-auto">AIGC Media Hub v3</span>
    </footer>
  );
}
```

### T6.8: `src/pages/HomePage.tsx`

```typescript
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-6">
      <h1 className="text-2xl font-bold">AIGC Media Hub v3</h1>
      <Card className="w-96">
        <CardContent className="pt-6 text-center text-muted-foreground">
          欢迎使用 AIGC Media Hub
        </CardContent>
      </Card>
      <Button>开始使用</Button>
    </div>
  );
}
```

### T6.9-T6.13: 子页面占位（以 AssetsPage 为例）

```typescript
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AssetsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">资产管理</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">资产浏览</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            资产浏览功能将在后续版本中实现
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
```

> 其余 5 个页面（AIServicesPage、TasksPage、TagsPage、PluginsPage）结构相同，仅替换标题和描述文案。

### 验证

- [ ] `npm run dev` 启动后浏览器显示 AppShell 布局
- [ ] 顶部 TitleBar（44px）+ 导航标签可见
- [ ] 左侧 Sidebar（260px）+ 导航菜单项可见
- [ ] 中央主内容区显示 HomePage（"欢迎使用" + shadcn Button）
- [ ] 底部 StatusBar（28px）+ "就绪"文本可见
- [ ] 点击 Sidebar 各菜单项 → URL 变化 + 内容切换 + 高亮跟随
- [ ] 点击 TitleBar 各标签 → 同上
- [ ] shadcn Button（首页）+ Card（子页面）正确渲染
- [ ] 访问未定义路由（如 `/unknown`）→ 重定向到 `/`
- [ ] 控制台零错误

### 不变量自检

- [ ] I1: `src-tauri/src/` 未修改（仅模板默认）
- [ ] I2: `grep -r "fetch\|axios\|useQuery\|useMutation" src/` 结果为空
- [ ] I3: 每个页面组件 < 30 行 JSX
- [ ] I4: 根目录无意外新增文件

---

## T7: 目录结构验证

**对应**: P7 | **预估**: 10min | **依赖**: T1-T6  
**Spec 场景**: 场景 5（构建检查）  
**不变量**: I4（项目根目录干净）

### 验证清单

- [ ] 项目根目录包含：`package.json`、`vite.config.ts`、`index.html`、`.gitignore`、`components.json`
- [ ] 项目根目录包含：`docs/`、`AGENTS.md`、`.codebuddy/`（原有文件未被覆盖）
- [ ] `src/` 目录结构：
  ```
  src/
  ├── main.tsx
  ├── App.tsx
  ├── index.css
  ├── components/
  │   ├── layout/
  │   │   ├── AppShell.tsx
  │   │   ├── Sidebar.tsx
  │   │   ├── TitleBar.tsx
  │   │   └── StatusBar.tsx
  │   └── ui/          ← shadcn 生成
  │       ├── button.tsx
  │       ├── card.tsx
  │       └── ... (14 个组件)
  └── pages/
      ├── HomePage.tsx
      ├── AssetsPage.tsx
      ├── AIServicesPage.tsx
      ├── TasksPage.tsx
      ├── TagsPage.tsx
      └── PluginsPage.tsx
  ```
- [ ] `src-tauri/` 目录结构：
  ```
  src-tauri/
  ├── Cargo.toml
  ├── tauri.conf.json
  ├── build.rs
  ├── icons/
  └── src/
      ├── main.rs
      └── lib.rs
  ```
- [ ] `src-tauri/src/` 仅含 `main.rs` + `lib.rs`（模板默认）

---

## T8: Tauri 集成验证

**对应**: P8 | **预估**: 20min | **依赖**: T1-T7  
**Spec 场景**: 场景 3（Tauri 桌面窗口）  
**不变量**: I1（零 Rust 业务代码）

### 前提确认

```powershell
# 确认 Rust 工具链
rustc --version  # 应为 1.80+
cargo --version

# 确认 Tauri CLI
cargo tauri --version  # 应为 2.x
```

### 步骤

```powershell
# 启动 Tauri 开发模式
cargo tauri dev
```

### 验证

- [ ] 首次编译完成（预计 3-8 分钟，后续秒级）
- [ ] Tauri 桌面窗口打开
- [ ] 窗口标题为 "AIGC Media Hub"
- [ ] 窗口中显示与 `npm run dev` 浏览器相同的 AppShell 布局
- [ ] Sidebar 导航切换在桌面窗口中正常工作
- [ ] TitleBar 标签切换在桌面窗口中正常工作
- [ ] 窗口尺寸约为 1280×800（Tauri 默认）

### 注意

- 首次 `cargo tauri dev` 会下载 Rust 依赖并编译，耗时长属于正常
- 如果 WebView2 未安装，Tauri 会自动下载安装
- 如果窗口标题不是 "AIGC Media Hub"，检查 `tauri.conf.json` 的 `app > title` 字段

---

## T9: 构建检查

**对应**: — | **预估**: 10min | **依赖**: T1-T8  
**Spec 场景**: 场景 5（构建检查零错误）  
**不变量**: I1、I2、I3、I4

### 步骤

```powershell
# Rust 编译检查
cargo check

# TypeScript 类型检查
npx tsc --noEmit

# Vite 生产构建
npm run build
```

### 验证

- [ ] `cargo check` 输出 "Checking aigc-media-hub" 且零 error
- [ ] `npx tsc --noEmit` 零 TypeScript 错误
- [ ] `npm run build` 成功，`dist/` 目录生成
- [ ] `src-tauri/src/*.rs` 总行数 < 100（I1 验证）

### 不变量终检

```powershell
# I1: Rust 行数检查
(Get-ChildItem src-tauri/src -Filter "*.rs" -Recurse | Get-Content | Measure-Object -Line).Lines
# 预期: < 100

# I2: 无数据获取
Select-String -Path "src/**/*.{ts,tsx}" -Pattern "fetch|axios|useQuery|useMutation" 2>$null
# 预期: 无匹配

# I3: 页面组件行数
(Get-Content src/pages/HomePage.tsx | Measure-Object -Line).Lines
# 预期: < 30（每个页面）
```

---

## T10: 清理与收尾

**对应**: — | **预估**: 10min | **依赖**: T9  
**Spec 场景**: 全部

### 步骤

1. 确认 `.gitignore` 覆盖所有生成产物：
   - `node_modules/` ✅
   - `dist/` ✅
   - `src-tauri/target/` ✅
   - `*.db` / `*.db-journal` ✅
2. 清理临时文件（如有）
3. 确认 `package.json` 中 `scripts` 字段完整：
   - `dev`: `vite`
   - `build`: `tsc && vite build`
   - `preview`: `vite preview`
   - `tauri`: `tauri`（Tauri 模板默认）
4. 更新 `.state-card.md` 标记进入 code 阶段

### 验证

- [ ] `npm run dev` 正常启动
- [ ] `cargo tauri dev` 正常启动
- [ ] `npm run build` 正常构建
- [ ] `cargo check` 通过
- [ ] `npx tsc --noEmit` 通过

---

## 任务依赖图

```
T1 (Tauri 创建)
 ├─ T2 (前端依赖)
 ├─ T3 (Tailwind v4)
 │    └─ T4 (shadcn/ui)
 └─ T5 (Vite 验证) ← 依赖 T1-T4
      └─ T6 (AppShell 布局)
           └─ T7 (目录结构验证)
                └─ T8 (Tauri 集成)
                     └─ T9 (构建检查)
                          └─ T10 (清理收尾)
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-05 | 初始 tasks.md 创建 — 10 个任务 + spec 场景映射 + 不变量检查 |
