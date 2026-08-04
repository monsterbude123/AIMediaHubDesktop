---
layer: fact
---

# 安全策略 — AIGC Media Hub v3

> **版本**: v3.0.0-alpha.6
> **最后更新**: 2026-07-06
> **适用范围**: AIGC Media Hub 桌面应用（Tauri v2 + Rust 后端 + React 前端 + SQLite）

---

## 1. 安全边界定义

AIGC Media Hub 是一个**本地桌面应用**。安全模型的核心前提：应用运行在用户的操作系统上，以用户身份执行，无网络暴露面。以下边界定义在此基础上展开。

### 1.1 工作区隔离

文件操作**仅限于用户配置的工作区目录**（通过 `storage_mounts` 表管理）：

- 资产扫描仅遍历已挂载的工作区路径
- 插件数据读写仅限自身数据目录（`data_dir` 字段指定）
- 所有文件路径操作在 `Storage` trait 层做路径规范化校验

```
工作区根 (workspace_root)
├── mount-a/          ← 用户挂载的存储源
├── mount-b/          ← 用户挂载的存储源
├── plugins/
│   ├── drama-bench/  ← 插件 A 数据目录（插件 A 可读写）
│   └── video-edit/   ← 插件 B 数据目录（插件 B 可读写，插件 A 不可访问）
└── app-data/         ← 平台自身数据
```

### 1.2 权限检查

所有插件 API 调用必须经过**双层权限门禁**：

**第一层 — PluginPermissionLayer (Tower Middleware)**:
```
请求进入 → 读取 Header X-Plugin-ID
  → 为空 → pass（平台 UI 自身调用，全权限）
  → DB 查询 plugin_registry → manifest.permissions
  → 请求路径匹配 RoutePermissionMap
  → permissions 包含所需权限 → pass
  → 不包含 → 403 Forbidden (错误码 501004)
```

**第二层 — PluginRateLimitLayer**:
- 每个插件每秒最多 30 次 API 调用
- 突发容许 10 次
- 基于内存 token bucket，per-plugin 独立计数
- 空 Header（平台 UI 调用）不限制

| 权限标识 | 允许的操作 |
|----------|-----------|
| `assets:read` | 查询资产列表、详情、内容、缩略图 |
| `assets:write` | 触发扫描、删除资产 |
| `tasks:create` | 提交 AIGC 任务 |
| `tasks:read` | 查询任务状态、订阅任务事件 |
| `tasks:cancel` | 取消进行中的任务 |
| `tags:read` | 查询标签、标签维度 |
| `tags:write` | 创建/修改/删除标签（仅限自身 scope） |
| `config:read` | 读取插件自身配置 |
| `config:write` | 写入插件自身配置 |

### 1.3 密钥处理

**API Key 与 OAuth Token 的安全链路**:

```
用户输入 API Key
  → 前端通过 HTTPS (fetch) 发送到 Rust 后端（Tauri IPC 场景下不经过网络）
  → Rust 后端：AES-256-GCM 加密（随机 nonce，每次加密不同密文）
  → 密文 + 加密元数据 → 写入 ai_service_keys 表
  → 内存中使用后立即 zeroize

⚠️ API Key 不经过 figment 配置层（ADR-016 明确标注）
⚠️ API Key 不写入日志（tracing span 中 redact 敏感字段）
⚠️ API Key 不返回给前端（GET 端点返回 masked: "sk-...****"）
```

**加密实现** (`utils/crypto.rs`):

| 组件 | 选择 | 说明 |
|------|------|------|
| 加密算法 | AES-256-GCM | 认证加密，防篡改 |
| 密钥派生 | 应用安装时生成随机主密钥，存储在 Tauri 安全存储 | 不与代码一起分发 |
| Nonce | 随机生成，每次加密唯一 | 防重放 |
| 内存清理 | `zeroize` crate | Key 使用后立即清零 |

### 1.4 HTTP 服务保护

嵌入式 Axum HTTP 服务（`localhost` 绑定）:

| 措施 | 配置 | 说明 |
|------|------|------|
| 绑定地址 | `127.0.0.1:{port}` | 仅本地回环，不暴露到局域网 |
| 状态变更 | JSON-only（`Content-Type: application/json`） | 拒绝 form/multipart 非预期输入 |
| CORS | `tower-http::cors` 限制 origin 为 `tauri://localhost` | 拒绝跨域请求 |
| 请求体大小 | `tower-http::limit` 限制 10MB | 防止内存耗尽 |
| 超时 | `tower-http::timeout` 30s | 防止慢速攻击 |
| 响应压缩 | `tower-http::compression-gzip` | 仅压缩，不解压请求体 |

### 1.5 会话隔离

- **插件上下文隔离**: 每个插件请求通过 `X-Plugin-ID` Header 标识来源。数据库查询时自动附加 `WHERE scope = 'app:{plugin_id}'` 过滤。
- **标签 scope 隔离**: 标签系统通过 `scope` 字段实现多租户视图（ADR-012）。插件只能操作 `scope = 'app:{id}'` 的标签。
- **任务 source 追踪**: `aigc_tasks.source` 记录任务来源插件，插件只能查询和取消自己提交的任务。

### 1.6 更新验证

Tauri 应用更新（`tauri-plugin-updater`）:

```
更新流程:
  1. 应用检查更新 → 获取更新清单（HTTPS）
  2. 下载更新包 → 验证 Ed25519 签名
  3. 签名不匹配 → 拒绝安装 + 记录安全事件
  4. 签名验证通过 → 安装更新
```

> Phase 1: 更新机制使用 Tauri 内置的 `tauri-plugin-updater`，签名验证由 Tauri 框架保证。

---

## 2. 插件安全

### 2.1 插件安全三不原则

| 原则 | 具体含义 | 实现方式 |
|------|----------|----------|
| **不持有 API Key** | 插件无法获取 Provider 的 API Key | 插件通过任务队列提交任务，平台代调用 AI API |
| **不操作数据库** | 插件无法直接读写 SQLite | 插件无数据库连接信息，只能通过 REST API |
| **不访问其他插件数据** | 插件间完全隔离 | 数据目录隔离 + 标签 scope 隔离 + 任务 source 隔离 |

### 2.2 Phase 1 隔离边界（明确声明）

Phase 1 的插件隔离是基于**约定 + API 层权限校验**的，不是沙箱级别的：

| 插件可以做 | 插件不应做（约定） | Phase 1 能否强制阻止 |
|-----------|-------------------|:---:|
| 通过 `@shared/` 调平台 API | 直接 fetch 第三方 API | ❌ 无法阻止 |
| 在自己的插件目录读写文件 | 访问其他插件数据目录 | ❌ 约定 |
| 订阅 events 事件 | 修改平台 DOM / CSS 变量 | ❌ 约定 |
| 使用 localStorage | 读取其他插件存储的 key | ❌ 约定 |

> **明确声明**: Phase 1 的隔离基于开发者约定，非运行时沙箱。用户应只安装可信来源的插件。Phase 3 将引入 iframe 隔离方案。

### 2.3 插件 Error Boundary

每个插件路由包裹 Error Boundary，防止单个插件崩溃影响整个应用：

```tsx
// 插件崩溃 → Error Boundary 捕获 → 显示降级 UI + 重新加载按钮
// 不会导致白屏或影响其他插件
```

### 2.4 未来隔离方案（Phase 3 规划）

| 隔离层级 | 方案 | 说明 |
|----------|------|------|
| DOM 隔离 | iframe + `postMessage` | 插件运行在独立 iframe 中 |
| 网络隔离 | CSP (Content Security Policy) | 限制插件可访问的域名 |
| 存储隔离 | `iframe` localStorage 天然隔离 | 浏览器同源策略保证 |
| 文件隔离 | `FilesystemBackend virtual_mode` | 插件看到的文件系统是虚拟化的 |

---

## 3. @asset 文件引用安全规则

平台中引用资产文件的 `@asset` 路径必须遵守以下规则：

### 3.1 路径解析规则

```
规则 1: 工作区范围内
  @asset 路径必须解析到已配置的工作区根目录下

规则 2: 路径遍历防护
  禁止 .. 逃逸工作区根
  示例: @asset/../../../etc/passwd → ❌ 拒绝

规则 3: 符号链接防护
  解析后的真实路径（realpath）不得逃逸工作区边界
  示例: @asset/escape-link → /etc/passwd → ❌ 拒绝

规则 4: 文件大小限制
  文本文件: 最大 50MB
  二进制文件: 不转储内容，仅返回元数据
```

### 3.2 实现

```rust
// 所有 @asset 路径解析必须经过此函数
fn resolve_asset_path(workspace_root: &Path, asset_path: &str) -> Result<PathBuf, SecurityError> {
    // 1. 拒绝空路径和绝对路径
    if asset_path.is_empty() || asset_path.starts_with('/') {
        return Err(SecurityError::InvalidAssetPath);
    }

    // 2. 拼接工作区根 + 规范化
    let resolved = workspace_root.join(asset_path);
    let canonical = resolved.canonicalize()?;

    // 3. 验证未逃逸工作区根
    if !canonical.starts_with(workspace_root.canonicalize()?) {
        return Err(SecurityError::PathTraversal);
    }

    // 4. 大小检查（文本文件）
    if canonical.is_file() {
        let meta = std::fs::metadata(&canonical)?;
        if meta.len() > 50 * 1024 * 1024 {
            return Err(SecurityError::FileTooLarge);
        }
    }

    Ok(canonical)
}
```

---

## 4. Out of Scope — 明确不属于安全漏洞

以下情况**不视为**本应用的安全漏洞，将不会在安全更新中处理：

### 4.1 用户主动操作

- 用户主动要求执行的文件操作（如手动删除资产、清空插件数据）
- 用户主动安装的恶意插件（插件在用户系统上以用户权限运行）
- 用户主动将敏感数据发送到已配置的 AI Provider

### 4.2 本地 DoS

- 仅影响当前用户的拒绝服务攻击（不破坏文件、不泄露密钥、不绕过权限）
- 例如：插件无限循环消耗 CPU、插件申请大量内存 → 用户可自行禁用插件

### 4.3 需要管理员权限

- 需要管理员/root 权限才能利用的问题
- 应用以用户身份运行，无提权能力

### 4.4 第三方组件

- 第三方 AI 服务（OpenAI / Claude / 兼容端点）自身的安全漏洞
- AI 模型自身的安全问题（prompt injection、模型幻觉等）
- 第三方 NPM crate 的已知漏洞（由 `npm audit` / `cargo audit` 常规扫描覆盖，不属于应用级漏洞）
- 用户安装的第三方插件自身的安全问题

### 4.5 操作系统级

- WebView2 自身的安全漏洞（由 Microsoft 修复）
- 操作系统文件权限配置不当导致的信息泄露
- 用户系统已被其他恶意软件入侵的情况

---

## 5. 漏洞报告流程

### 5.1 报告方式

如发现安全漏洞，请通过以下方式**私下**报告（请勿在公开 Issue 中披露）：

📧 **安全报告邮箱**: `security@aigc-media-hub.dev`

**报告应包含**:
- 漏洞描述（受影响模块、攻击前提条件）
- 复现步骤（越详细越好）
- 影响评估（信息泄露 / 权限绕过 / 数据破坏 / 远程代码执行）
- 建议修复方案（如有）

### 5.2 处理时间线

```
Day  0   收到报告 → 确认收悉（24h 内回复）
Day  1-3 安全团队验证 → 确认漏洞严重级别
Day  4-7 开发修复 → 内部测试
Day  8-14 发布安全更新 → 通知报告者
Day  30+ 公开披露（CVE 申请，如适用）
```

### 5.3 严重级别定义

| 级别 | 定义 | 示例 |
|------|------|------|
| **严重** | 远程代码执行、API Key 泄露、权限完全绕过 | 通过插件获取所有用户的 API Key |
| **高** | 权限部分绕过、敏感信息泄露、数据破坏 | 插件 A 读取插件 B 的配置文件 |
| **中** | 安全机制降级、有限信息泄露 | 速率限制被绕过 |
| **低** | 安全深度防御问题、非关键信息泄露 | 错误消息暴露内部路径 |

### 5.4 披露策略

- 修复发布后，在 Release Notes 中致谢报告者（除非报告者要求匿名）
- 严重/高级别漏洞 30 天后发布完整技术细节
- 中/低级别漏洞在修复时同步公开

---

## 6. 依赖安全审计

常规安全扫描（每次 CI 运行）:

```bash
# Rust 依赖漏洞扫描
cargo audit

# Rust 依赖许可证 + 安全策略
cargo deny check

# 前端依赖漏洞扫描
pnpm audit
```

**发现漏洞的处理策略**:

| 严重度 | 处理 |
|--------|------|
| Critical / High | 立即升级，阻塞发布 |
| Medium | 当前 Sprint 内升级 |
| Low | 记录 backlog，下次依赖升级时处理 |

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-06 | v3.0.0-alpha.6 | 初始版本：安全边界定义、插件安全三不原则、@asset 路径规则、Out of Scope 界定、漏洞报告流程 |
