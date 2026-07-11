# 13-bottom-panel-terminal — Proposal (Phase 2)

> **Change**: 13-bottom-panel-terminal | **阶段**: proposal | **复杂度**: 🔴 HIGH
> **协调 change**: 11-bottom-panel-shared | **依赖**: 10-app-shell ✅ Accept
> **PoC 前置**: 本 change 准入条件,PoC 不通过 → 降级或回退占位

---

## Why

10-app-shell 已 Accept,BottomPanel 5 Tab 容器就绪。当前 `src/components/layout/BottomPanelContent.tsx` 的 `TerminalPlaceholder` 仅显示"终端功能预留 — Phase 2 实现"(参见原型图 3)。本 change 将该占位升级为**真实 PTY 终端**,支撑用户在 AIGC 媒资中心内执行本地 shell 命令(AIGC 任务调试、ComfyUI 脚本验证、批量文件处理)。终端 Tab 是 BottomPanel 5 Tab 中唯一需 Rust 后端深度集成的子模块,技术风险最高。

---

## What

**Rust 后端**
- 集成 `portable-pty 0.8` 抽象 PTY(macOS/Linux → Unix PTY;Windows → ConPTY)
- 新增 Tauri Command `spawn_terminal(shell, cwd) → TerminalId`
- 新增 WebSocket 端点 `/ws/terminal/{id}` 处理 stdin/stdout/stderr/resize/exit
- `TerminalRegistry` (HashMap<TerminalId, PtySession>) 管理多实例生命周期

**React 前端**
- 集成 `@xterm/xterm` + `@xterm/addon-fit` + `@xterm/addon-web-links`
- 每个终端实例 = xterm.js Terminal + WebSocket Client
- 工具栏:新建 / 关闭 / 清屏 / 复制 / 重命名
- 快捷键:⌃+` 切换面板 · ⌃+⇧+` 新建终端
- 主题跟随系统深色模式

**状态管理**
- 新增 `terminalStore` (Zustand) 管理多终端子 Tab 列表
- **不扩展** `panelStore`(保持职责隔离,符合 ADR-020)

---

## Capabilities

| # | 能力 | 验证方式 |
|---|------|---------|
| C1 | Tauri 2 + portable-pty 集成 | PoC + 集成测试(见 PoC Plan) |
| C2 | 多终端实例生命周期 (spawn/write/resize/kill) | Rust 状态机单测 + E2E |
| C3 | WebSocket 双向通信 (输入/输出/调整大小/退出) | contract test + 负载测试 |
| C4 | xterm.js 前端渲染 (ANSI 颜色、光标、UTF-8) | E2E 视觉 (Playwright 截图) |
| C5 | 跨平台 PTY 抽象 (Unix PTY / ConPTY) | CI 三平台 E2E 矩阵 |
| C6 | 危险命令沙箱 (可配置拦截规则 + dry-run 提示) | 安全单测 (规则集 100% 覆盖) |
| C7 | 主题适配 (随系统深色/浅色切换) | 视觉回归 + 主题切换单测 |
| C8 | 同时活动终端数限制 (默认 3,可配置) | 边界单测 + 状态机测试 |

---

## Non-Goals

- ❌ SSH / 远程终端(仅本地 PTY)
- ❌ 分屏多窗格(split panes),仅支持多 Tab
- ❌ 命令补全 / 语法高亮 / 智能提示
- ❌ 终端录制 / 回放 / 持久化历史(会话结束即清)
- ❌ 自定义 shell hook / alias 注入
- ❌ 进程级资源监控(CPU/内存)— 留待后续

---

## Impact

### 技术影响

| 模块 | 变更 | 风险 |
|------|------|------|
| `src-tauri/Cargo.toml` | 新增 `portable-pty`, `tokio-tungstenite`, `bytes` | 🟡 MED |
| `src-tauri/src/commands/terminal.rs` | 新增 (~300 LOC) | 🟢 LOW |
| `src-tauri/src/http/ws.rs` | 新增 WebSocket 路由 | 🟢 LOW |
| `tauri.conf.json` | 开启 `shell:default-permissions` + 自定义 scope | 🟡 MED |
| `BottomPanelContent.tsx` | `TerminalPlaceholder` → `<TerminalView />` | 🟢 LOW |
| `src/components/terminal/*` | 新增 ~5 组件 | 🟢 LOW |
| `src/shared/stores/terminalStore.ts` | 新增 Zustand store | 🟢 LOW |
| `package.json` | 新增 `@xterm/xterm` + 2 addon | 🟡 MED |

### 业务影响

- 终端运行用户级 shell → 必须 C6 沙箱(拦截 `rm -rf /`、`mkfs`、`shutdown` 等)
- 每终端 1 进程 → C8 限制 + 空闲超时自动 kill(默认 10 分钟)
- 长输出 OOM 风险 → 流式分块 + 客户端缓冲上限 10MB
- 编码 → 强制 UTF-8,启动时 `LC_ALL=C.UTF-8`

---

## Out of Scope

- 终端输出搜索 (`Ctrl+F` 查找)— VSCode 级特性
- 跨 AIGC Media Hub 实例共享终端
- 终端 Tab 持久化(应用重启不恢复)— 与 VSCode 行为一致

---

## PoC Plan (前置准入)

### 任务清单 (2-3 天)

1. 创建 `poc/terminal-poc/` 最小 Tauri 2 项目
2. 集成 `portable-pty 0.8`,验证三平台 `cargo build`
3. 实现 `spawn_pty(shell)` → 写 "hello" → 读 stdout
4. 集成 xterm.js,实现"输入 → WS → PTY → 输出"最小链路
5. 测试场景:
   - bash/zsh: `echo hello`, `ls -la`, `ls --color`(ANSI)
   - PowerShell: `Get-Date`, `Write-Host "test"`
   - cmd: `echo test`, `dir`
6. 调整大小:xterm.js cols/rows → PTY winsize 同步
7. 异常:PTY 崩溃、shell 不存在、cwd 非法

### 通过标准

- [ ] 三平台 cargo build + pnpm build 全绿
- [ ] 输入/输出/调整大小端到端延迟 < 50ms
- [ ] 1000 行 ANSI 输出无丢字符(对比 xterm.js 期望)
- [ ] PTY 进程崩溃 → WS 正确关闭,前端显示"进程已退出"
- [ ] 3 个并发终端 < 150MB RSS

### 降级路径

- PoC 失败 → Tauri sidecar + 独立 `node-pty` 进程(+50MB 体积)
- sidecar 也失败 → 保持 TerminalPlaceholder,本 change 降级 P4

---

## Risks

| 等级 | 风险 | 缓解 |
|------|------|------|
| 🔴 HIGH | Tauri 2 + portable-pty 兼容性 (主进程 vs WebView 线程) | **PoC 必做** |
| 🟡 MED | 跨平台 PTY 差异 (Windows ConPTY 偶发挂起) | E2E 矩阵 + 监控 |
| 🟡 MED | 安全 (沙箱规则需评审) | 安全 review 必查 |
| 🟢 LOW | 编码 (强制 UTF-8) | LC_ALL=C.UTF-8 |
| 🟢 LOW | xterm.js 体积 (~100KB gz) | 可接受 |

---

## Open Questions

1. **Q1** — 用户是否接受"PoC 不通过 → 降级 sidecar → 再失败则保持占位"流程?
2. **Q2** — 沙箱默认拦截规则集是否过严?是否需用户可配置白名单?
3. **Q3** — 空闲超时 10 分钟是否合理?是否需用户偏好持久化?
4. **Q4** — 多终端子 Tab 是否支持拖拽重排(类似浏览器 Tab)?

---

**下一步**: 等待用户确认 Q1-Q4 → 委派 spec-writer 撰写 spec.md
