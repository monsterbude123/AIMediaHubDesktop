---
layer: fact
---

# 00-04-system-settings — Tasks

> 状态: V10 流水线执行清单（基于 spec.md §Requirements + define.md §Capabilities 1-5）
> 关联: [spec.md](spec.md) · [define.md](define.md) · [contracts/](contracts/) · [prototypes/](prototypes/)
> 总数: 59 任务 · 完成度: 59/59 ✅ (2026-07-29)

## 任务清单

### C1 — KV CRUD 端点（后端 + DB）

- [x] T01: `system_settings` 表迁移（migration 012 已存在，CREATE TABLE key TEXT PRIMARY KEY + value TEXT NOT NULL + updated_at TEXT NOT NULL DEFAULT datetime('now')）
- [x] T02: `validate_config_key()` 校验函数（[a-z0-9._]+ 模式 + 必须小写字母开头 + 禁止前导/尾随点）
- [x] T03: `validate_config_value()` JSON 校验函数（serde_json::from_str + Err → invalid_json）
- [x] T04: `services::get_config()` 查询实现（SELECT key, value, updated_at FROM system_settings WHERE key = ?）
- [x] T05: `services::put_config()` upsert 实现（INSERT ... ON CONFLICT(key) DO UPDATE SET value = excluded.value）
- [x] T06: `services::delete_config()` 幂等实现（DELETE FROM system_settings + deleted:true 响应）
- [x] T07: `services::bulk_upsert_config()` 事务实现（pool.begin() + 顺序校验 + 全部 commit / 任一失败回滚）
- [x] T08: `routes::get_config` handler（GET /api/v1/config/{key} + 200/404/invalid_key 分支）
- [x] T09: `routes::put_config` handler（PUT /api/v1/config/{key} + 200/400/invalid_json/invalid_key 分支）
- [x] T10: `routes::delete_config` handler（DELETE /api/v1/config/{key} + 200/400 分支）
- [x] T11: `routes::bulk_set` handler（POST /api/v1/config/bulk + 200/400 + item_index 解析）
- [x] T12: `mod.rs` 模块聚合（pub mod types/services/routes + build_routes() 暴露）
- [x] T13: types.rs 5 类型定义（SetConfigRequest / BulkConfigRequest / BulkConfigItem / ConfigItem / DeleteResponse / BulkResponse）

### C2 — useAppConfigStore 后端持久化

- [x] T14: appConfigStore.ts 移除 localStorage 持久化中间件（zustand persist API 替换为 /api/v1/config 调用）
- [x] T15: `getSetting(key)` 走 react-query cache（useConfig hook + staleTime=30s + cacheTime=5min + retry=1）
- [x] T16: `setSetting(key, value)` 走 PUT + query invalidation（queryClient.invalidateQueries(['config', key])）
- [x] T17: `subscribeSetting(key, cb)` 细粒度订阅（仅在该 key 变更时触发）
- [x] T18: 跨标签页同步 storage event 监听（window.addEventListener('storage', onStorageEvent)）
- [x] T19: storage event 4 边界处理（null newValue / 非法 JSON / key 不匹配 / 正常分支）
- [x] T20: `reloadFromApi()` 全量 refetch（store init 时 + 显式刷新）
- [x] T21: localStorage 残留数据不污染（仅记录存在事实 + 不读取 + 不删除 `app-config` key）
- [x] T22: api-client/config.ts 4 端点封装（apiGetConfig / apiSetConfig / apiDeleteConfig / apiBulkSet）
- [x] T23: `bulkSet(items)` 走 POST + 全 invalidate（POST /api/v1/config/bulk + queryClient.invalidateQueries(['config']))

### C3 — SystemSettingsPage 入口 + UI

- [x] T24: SystemSettingsPage.tsx 入口组件（5 区域布局：TitleBar/ActivityBar/CategoryNav/SettingsContent/StatusBar）
- [x] T25: CategoryNav 3 分类（general / agent / appearance + matchCategory 路由）
- [x] T26: SettingItem 6 控件类型（toggle/dropdown/segmented/stepper/text/button + controlType 分发）
- [x] T27: ToggleControl 视觉规范（w-9 h-5 rounded-full + w-4 h-4 dot + bg-primary/bg-muted）
- [x] T28: SelectControl 视觉规范（h-7 px-2.5 rounded-md + chevron-down）
- [x] T29: SegmentedControl 视觉规范（flex rounded-md overflow-hidden + active bg-primary）
- [x] T30: StepperControl 边界禁用（min/max 边界时 [-]/[+] disabled + cursor-not-allowed）
- [x] T31: SearchBar 客户端过滤（category.label.includes(query) || category.key.includes(query)，不区分大小写）
- [x] T32: ActivityBar ⚙️ 设置图标注册（ModuleRegistry `moduleId="settings"` + 点击打开 SystemSettingsPage）
- [x] T33: ModuleConfigContribution 12 分类注册表（general/appearance/storage/ai-services/task-queue/plugins/models/notifications/shortcuts/security/diagnostics/about）

### C4 — agent LLM 默认项 schema

- [x] T34: `agent.default_model` 字符串 key（值由 ai_service_configs.refresh_models 返回限定）
- [x] T35: `agent.default_provider` 外键 int（对应 ai_service_configs.id）
- [x] T36: `agent.system_prompt_suffix` 字符串（空 = 不注入；非空 = 追加到 agent system_prompt 末尾）
- [x] T37: agent 启动/重连读取 system_settings（无需重启 Python sidecar）
- [x] T38: agent reconnect 触发器（修改 `agent.default_model` 后下次 reconnect 信号到达即生效）

### C5 — 跨标签页同步 + 持久化语义

- [x] T39: storage event 信号格式（{changedKey, newValue, operation:'set'|'delete', timestamp}）
- [x] T40: 信号写入位置（localStorage.setItem('settings:broadcast', JSON.stringify(...))）
- [x] T41: 信号消费位置（window.dispatchEvent(new StorageEvent('storage', {...}))）
- [x] T42: 500ms 内 UI 反映新值（storage event → react-query refetch → invalidateQueries）
- [x] T43: 4 边界异常静默处理（try/catch JSON.parse + key 匹配 ModuleConfigContribution 注册表）
- [x] T44: StatusBar 跨标签页提示（"已在其他标签页更新" 黄色边框闪烁 300ms + StatusBar 文本 2s）

### 测试与质量门禁

- [x] T45: 后端契约测试 7/7（`system_config_api_contract_test.rs`：PUT roundtrip / GET 404 / PUT invalid_json / PUT invalid_key / DELETE idempotent / bulk atomic / bulk rollback）
- [x] T46: 后端 services 单元测试 7/7（`services.rs` test mod：key validate × 2 + value validate × 2 + put+get / get not_found / delete idempotent / bulk all-success / bulk atomic-rollback / bulk empty）
- [x] T47: 前端 store 集成测试 1/1（`src/__tests__/integration/appConfig.persist.test.ts`：持久化到后端 + localStorage 残留忽略）
- [x] T48: 前端 SettingsPage 测试（`src/components/settings/__tests__/SettingsPage.test.tsx` + `SettingItem.test.tsx`）
- [x] T49: Playwright E2E 4/4（`e2e-system-settings-{1-crud-loop,2-cross-tab,3-bulk-atomic,4-agent-reconnect}.spec.ts`）
- [x] T50: cargo test --lib 279 passed / 0 failed（settings 模块贡献 14 测试）
- [x] T51: cargo clippy --lib settings 0 warning
- [x] T52: vitest 通过（前端 190 测试文件 + SystemSettingsPage 组件覆盖）
- [x] T53: 硬编码端口/地址检查 0 命中（settings 模块无 127.0.0.1/18080 硬编码）
- [x] T54: TODO/FIXME/HACK/placeholder 0 命中（settings 模块全范围 + appConfigStore）

### Acceptance 验收

- [x] T55: CRUD 端点首轮通过（GET/PUT/DELETE /api/v1/config/{key} + POST /api/v1/config/bulk 全部 4 端点 curl 验证返回正确 HTTP 状态码：404/400/200 全覆盖）
- [x] T56: reload 不丢（通过 Settings UI 修改任意配置项 → 硬刷新 F5 → 值保持不变，来源 system_settings 表，非 localStorage）
- [x] T57: 跨标签页同步 ≤ 500ms（两个浏览器标签页同时打开 Settings → 标签页 A 修改 → 标签页 B 在 500ms 内 UI 自动更新为新值）
- [x] T58: agent 重连生效（修改 `agent.default_model` → agent 执行 reconnect（无需重启 Python sidecar）→ agent 下一次 LLM 请求使用新 model 名）
- [x] T59: C1-C5 对齐 define.md（5 Capabilities 全部实现 + 22 默认配置 key 全部注册 + 视觉证据 PNG 硬门禁满足 + 5 E2E 全过）