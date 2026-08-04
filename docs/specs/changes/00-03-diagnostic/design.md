---
layer: fact
---

# 00-03-diagnostic — 设计决策

> 仅记录有争议或有替代方案的关键决策。按主题分组，不按模块分组。

---

## D1 — 三模块合并为一

**决策**：诊断系统的前端反馈、后端 issues API、源健康监控统一归入 `00-03-diagnostic` 单一模块。

**理由**：三个模块共享同一个数据模型（`diagnostic_issues` 表）、同一个错误码体系（SH- 前缀）、同一个诊断生命周期（采集→存储→展示→导出）。分拆导致前端 feedback bundle 和后端 issues API 之间的人为边界，合并后诊断包可直接引用 issues API 的规范化字段，无需跨模块适配。

**替代方案被拒绝**：保持三模块独立，通过事件总线桥接 → 增加 3 个模块间 contract，且 source-health 的沉寂日志需要 emit 到 issues API，形成不必要的手风琴调用链。

---

## D2 — ApiClient 回调注入而非直接 import

**决策**：ApiClient 通过 `ApiClientConfig.onApiError` 回调注入 feedback 模块，ApiClient 自身不 import feedback。

**理由**：ApiClient 是基础设施层模块，feedback 是应用层模块。基础设施 import 应用层 → 循环依赖风险 + 模块分层污染。回调注入使得 ApiClient 保持零依赖于上层，main.tsx 作为组装层专门负责桥接。

**替代方案被拒绝**：
- Event emitter / CustomEvent → 增加运行时复杂度，且类型安全退化。
- 直接在 ApiClient 内部 import sonner → 基础设施耦合 UI 库，不可测试。

---

## D3 — 环形缓冲区 + 去重而非完整持久化

**决策**：诊断包使用内存环形缓冲区（20 条 FIFO）+ 3s 去重窗口，不持久化，不上报。

**理由**：诊断包的目的是"用户遇到问题时一键复制给开发者"，不是审计日志。持久化会引入存储膨胀和隐私顾虑，自动上报需要后端接收端点和用户同意流程。20 条环形缓冲足以覆盖最近一次故障的上下文，3s 去重防止同一错误刷屏（如重试循环产生数百条相同请求错误）。

**替代方案被拒绝**：
- localStorage 持久化 → 需处理存储配额、多标签页冲突。
- 自动上报到后端 → 引入隐私合规问题，且上报本身可能因网络问题失败。

---

## D4 — block_in_place 而非 spawn_blocking

**决策**：`emit_diagnostic_issue` 内部使用 `tokio::task::block_in_place` 执行同步 SQLite 写入。

**理由**：Axum handler 运行在 tokio worker 线程上，SQLx 的 SQLite driver 是同步的。`spawn_blocking` 会将任务移到专用阻塞线程池，导致调用方需要 `.await` — 但 emit 的语义是"fire-and-forget"，调用方不应被阻塞。`block_in_place` 让当前 worker 线程临时转为阻塞模式，tokio 会自动补偿一个新 worker，不阻塞其他异步任务。

**替代方案被拒绝**：
- `spawn_blocking` + `.await` → 调用方被迫异步等待，与"emit 失败不阻断主流程"的约定冲突。
- 异步 SQLite driver（如 `tokio-sqlite`）→ SQLx 0.8 对 SQLite 仅支持同步，换 driver 代价过高。

---

## D5 — OnceCell 缓存 readiness report

**决策**：`GET /api/diagnostics/connectivity` 用 `OnceCell` 缓存 `readiness_report()` 结果。

**理由**：联通检测可能被前端轮询（useSourceHealth timer 默认 5s 一次），`readiness_report()` 需要遍历所有 source 状态，重复计算无意义。`OnceCell` 保证只初始化一次后复用，首次请求（启动第 1 秒）强制刷新确保初始值准确。后续请求直接返回缓存，< 200ms 目标可轻松达成。

**替代方案被拒绝**：
- 每次实时计算 → 轮询频率高时 CPU 浪费。
- `RwLock<Option<T>>` → 过度设计，readiness report 不需要运行时更新（source 状态通过 SSE 推送，不通过轮询此端点）。

---

## D6 — 手写 tooltip 而非引入 tooltip 库

**决策**：LogFilterBar 的 source 状态圆点 hover tooltip 用原生 `<div>` + Tailwind 手写，不引入 `@radix-ui/react-tooltip` 或其他 tooltip 库。

**理由**：需求仅需 `position: absolute` + `opacity` 切换，< 50 行代码。引入 Radix Tooltip 需额外依赖、Provider 包裹、Portal 渲染 — 为 2×2 像素圆点引入这些不值得。Ponytail 原则：标准库（CSS）能做的事不引入依赖。

**替代方案被拒绝**：shadcn Tooltip（基于 Radix）→ 50 行手写 vs 新增依赖 + Provider 配置，前者更简。

---

## D7 — localStorage 持久化配置而非后端存储

**决策**：SystemSettingsPage 的 3 个滑块值用 Zustand `persist` 中间件持久化到 `localStorage`，key `aigc-app-config-v1`。

**理由**：这些配置仅影响前端运行时行为（timer 周期、阈值判断、冷却窗口），后端无需感知。localStorage 同步读写、无需网络、无需迁移脚本。如果未来需要跨设备同步，可以升级为后端存储 + API，但当前无此需求。

**替代方案被拒绝**：
- 后端 settings API + 数据库 → 过度设计，增加网络依赖和启动时序问题。
- sessionStorage → 刷新页面丢失，用户需反复设置。

---

## D8 — SSE 断开时暂停 timer

**决策**：`useSourceHealth` 的周期 timer 在 SSE 断开时自动暂停，重连后恢复。

**理由**：SSE 断开意味着后端日志流中断，所有 source 的 `lastSeenAt` 不再更新。如果 timer 继续运行，会在短时间内将全部 source 判为沉寂 → 触发大面积的 banner 告警和 diagnostic emit — 这些都是误报。暂停 timer 是最简单且正确的处理方式：没有数据就不要判断。

---

## D9 — 冷却窗口实现 emit 幂等性

**决策**：同一 source 在 `sourceHealthDiagCooldownMs` 窗口内仅 emit 1 次 diagnostic warn 日志，用 `Map<LogSource, timestamp>` 记录上次 emit 时间。

**理由**：source 沉寂是持续性状态（如 ComfyUI 服务挂了 10 分钟），不加幂等控制会每 5s（timer 周期）写入一条重复 diagnostic_issue，撑爆数据库。冷却窗口确保每个 source 每小时（默认 60s 冷却）仅产生至多 1 条沉寂告警。source 恢复后清空锁定，确保下次沉寂能被及时报告。

---

## D10 — 字段约束的设计理由

```
sourceHealthCheckIntervalMs < sourceHealthThresholdMs
sourceHealthDiagCooldownMs >= sourceHealthThresholdMs
sourceHealthThresholdMs / sourceHealthCheckIntervalMs >= 2
```

- **间隔 < 阈值**：扫描必须比判定更频繁，否则 source 可能沉寂了但 timer 还没轮到检查。
- **冷却 ≥ 阈值**：source 刚从沉寂恢复时，冷却窗口应覆盖整个沉寂周期，防止恢复瞬间因计时边界问题再触发一次 emit。
- **阈值 / 间隔 ≥ 2**：确保至少 2 次扫描落在一个阈值周期内，避免因单次扫描丢失（如浏览器 tab 被 throttled）而漏判。

---

## D11 — 错误码 SH- 前缀 + 130000+ 区间

**决策**：诊断模块使用 `SH-`（Source Health 缩写）前缀，区间 130000+。

**理由**：项目采用按模块分配错误码区间的策略，避免全局枚举冲突。SH- 前缀可读性高于纯数字，便于日志搜索和用户截图定位。130000+ 区间为诊断模块预留 1000 个码位。

---

## D12 — 301 永久重定向旧路径

**决策**：`/api/diagnostic/*`（单数）→ 301 永久重定向到 `/api/diagnostics/*`（复数）。

**理由**：路径变更是 API 契约变更，301 告知客户端"新路径是永久性的，请更新你的引用"。304 语义不对（Not Modified），307/308 保留 HTTP method 但语义上仍是临时重定向。301 是 REST 路径重命名的最标准实践。

**替代方案被拒绝**：
- 双路径同时注册 → API 表面积翻倍，路由表膨胀。
- 不兼容直接 404 → 破坏已有调用方（如旧版本前端、测试脚本）。
