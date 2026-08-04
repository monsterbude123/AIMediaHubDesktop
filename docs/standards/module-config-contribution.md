---
layer: fact
---

# ModuleConfigContribution 协议 — 后续模块向系统设置中心贡献设置项的标准

> **目的**：回答业务模块开发者的疑问——"我新增了一个配置项（如「资产扫描并发数」），如何让它出现在桌面端右上角齿轮 → 系统设置页里，让用户能持久化调整？"
> **生效日期**: 2026-07-29
> **适用范围**: 所有后续 change（01-04-mcp-tools / 02-01-deepagents-infra / 03-01~06 / 01-03-asset-management 增量）
> **关联文档**:
> - [module-integration.md §4](module-integration.md)（模块注册 + ModuleDef 协议）
> - [docs/specs/changes/00-04-system-settings/spec.md](../specs/changes/00-04-system-settings/spec.md)（系统设置权威规格）
> - [src/shared/stores/appConfigStore.ts](../../src/shared/stores/appConfigStore.ts)（Zustand store 实现）
> - [src/shared/module-registry.diagnosticHealth.ts](../../src/shared/module-registry.diagnosticHealth.ts)（已有实现参考）

---

## 1. TL;DR — 5 步流程

> **业务模块要把一个运行时参数放进「系统设置」页，只需 5 步**：

```text
Step 1 ─ 后端白名单 ─ 在 services::validate_config_key 中放行 key（驼峰合法）
              文件: src-tauri/src/modules/settings/services.rs
Step 2 ─ 前端注册 ─ 在 SETTING_REGISTRY 加 metadata（类型 + min/max + default）
              文件: src/shared/stores/appConfigStore.ts (SETTING_REGISTRY 段)
Step 3 ─ 写贡献 ─ 新建 src/shared/module-registry.<module>.ts 导出 <MODULE>_CONTRIBUTION
              参考: src/shared/module-registry.diagnosticHealth.ts
Step 4 ─ 接入注册 ─ src/shared/module-registry.tsx::registerAllModules() 末尾追加
              useAppConfigStore.getState().registerContribution(<MODULE>_CONTRIBUTION)
Step 5 ─ 业务读取 ─ useAppConfigStore((s) => s.getSetting('<key>'))
              或 useAppConfigStore.getState().getSetting('<key>')（一次性）
```

**完整代码 + 资产扫描并发示例见 §4**。

---

## 2. 协议矩阵（4 件套）

> 「系统设置」一项配置的端到端生命周期由 4 层协议共同保证。**任一缺失都导致 Settings 页显示异常或后端 400**。

| 层 | 文件 | 协议职责 | 校验时机 |
|----|------|---------|---------|
| **L1 后端 DB Schema** | `src-tauri/src/db/migrations/012_system_settings.sql` | `system_settings(key, value, value_type, category, updated_at)` 持久化表 | DB migration |
| **L2 后端服务校验** | `src-tauri/src/modules/settings/services.rs` :: `validate_config_key` | 拒绝非法 key（首字符、空、长度、字符集） | 每次 PUT/GET/DELETE |
| **L3 前端类型注册表** | `src/shared/stores/appConfigStore.ts` :: `SETTING_REGISTRY` | 字段类型 + 取值范围 + 默认值 + 错误码 | `getSetting` / `setSetting` 入口 |
| **L4 前端贡献协议** | `src/shared/stores/appConfigStore.ts` :: `ModuleConfigContribution` | 业务模块向 store 注册自己的设置项；被 SystemSettingsPage 读取渲染 | 启动时 `registerContribution` |

### 2.1 L1 后端 DB Schema

```sql
CREATE TABLE system_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,           -- JSON 字符串
    value_type TEXT,                    -- 'string' / 'number' / 'boolean' / 'json'
    category   TEXT,                    -- 归类（general/appearance/.../diagnostics/about）
    updated_at TEXT NOT NULL
) STRICT;
```

> **category 枚举**（与前端 `SettingCategory` 一致）：
> `general` / `appearance` / `storage` / `ai-services` / `task-queue` / `plugins` / `models` / `notifications` / `keyboard` / `security` / `diagnostics` / `about`

### 2.2 L2 后端 key 校验规则（2026-07-29 放宽）

```rust
// src-tauri/src/modules/settings/services.rs::validate_config_key
// 字符集: [a-zA-Z0-9._]+
// 首字符: ASCII 字母（防御非 ASCII / 数字前缀）
// 不允许尾随点
```

> **历史变更**: 2026-07-29 放宽规则允许大写字母，兼容前端驼峰命名（`ui.diagnosticModuleEnabled` / `workbench.sidebarWidth` / `diagnostic.sourceHealthThresholdMs`）。
> **不向后兼容窗口**: 已在同日 cargo rebuild + 端到端验证（Settings 页 0 error / 0 warning）。

### 2.3 L3 前端注册表

```typescript
// src/shared/stores/appConfigStore.ts
interface SettingMeta {
  type: 'enum' | 'boolean' | 'number';
  options?: string[];      // 仅 enum
  min?: number;            // 仅 number
  max?: number;            // 仅 number
  outOfRangeCode?: string; // 错误码（E_CONFIG_*）
}

const SETTING_REGISTRY: Record<string, SettingMeta> = {
  // 已存在: ui.theme / ui.diagnosticModuleEnabled / workbench.* / editor.* / diagnostic.*
};
```

### 2.4 L4 贡献协议

```typescript
export interface SettingItemDef<T = unknown> {
  id: string;                  // 'category.field'，必须在 SETTING_REGISTRY 中存在
  label: string;
  description?: string;
  control: 'switch' | 'select' | 'slider' | 'number' | 'text';
  defaultValue: T;
  value: T;                    // 当前值（从 useAppConfigStore.getSetting 读）
  controlProps?: { options?, min?, max?, step?, pattern?, maxLength?, integer? };
  category: SettingCategory;
  keywords?: string[];         // 用于搜索框匹配
}

export interface ModuleConfigContribution {
  moduleId: string;            // 唯一模块 ID（与 MODULE_DEFS.id 对齐）
  items: SettingItemDef[];     // 该模块贡献的所有设置项
}
```

> **同 moduleId 重复注册** → 抛 `E_CONFIG_MODULE_DUPLICATE` 错误。启动时唯一性由 `registerAllModules()` 内置。

---

## 3. Key 命名规范

### 3.1 格式

```
<moduleId>.<fieldName>
```

- **moduleId**: 与 `ModuleDef.id` 一致（小写 kebab-case 或单词，如 `assets` / `diagnostic` / `ai-services`）
- **fieldName**: 驼峰命名（首字母小写，后续单词首字母大写）
- **正则**: `^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$`
- **最小长度**: 2 段（`moduleId.fieldName`），禁止单段 key

### 3.2 合规示例

| Key | 模块 | 用途 |
|-----|------|------|
| `assets.scanConcurrency` | 资产管理 | 扫描并发数 |
| `assets.autoIndexOnMount` | 资产管理 | 挂载时自动建索引 |
| `diagnostic.sourceHealthThresholdMs` | 诊断 | 源活跃度阈值 |
| `ai-services.requestTimeoutMs` | AI 服务 | 请求超时 |
| `models.downloadChunkSizeMb` | 模型管理 | 下载分片大小 |

### 3.3 反例（禁止）

| 错误写法 | 原因 |
|---------|------|
| `ScanConcurrency` | 无模块前缀，冲突风险 |
| `assets.scan_concurrency` | snake_case 与前端 SETTING_REGISTRY 不一致（驼峰） |
| `assets.ScanConcurrency` | 段首字母大写（破坏正则） |
| `assets.scan.concurrency` | 段前缀不可包含点（破坏 regex segment） |

---

## 4. 5 步接入流程 — 资产扫描并发示例

> **场景**: 资产管理模块新增"扫描并发数"配置（默认 4，范围 1-16），需要在系统设置 → 任务队列分类下显示。

### Step 1 ─ 后端白名单

> 2026-07-29 已放宽 `validate_config_key` 允许驼峰。**新 key 不需要改后端**。
> 仅当 key 包含非字母数字下划线点时需要调整（极少见）。

### Step 2 ─ 前端 SETTING_REGISTRY

**文件**: `src/shared/stores/appConfigStore.ts`

```typescript
// 在 SETTING_REGISTRY 内追加:
'assets.scanConcurrency': {
  type: 'number',
  min: 1,
  max: 16,
  outOfRangeCode: E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE, // 复用现有数字错误码
},
```

> **首字母规则**: `id` 的 moduleId 段必须匹配 `SETTING_ID_PATTERN` = `^(ui|workbench|editor|diagnostic)\.[a-z][a-zA-Z0-9]*$`（2026-07-29 状态）。
> ⚠️ **当前已知缺口**: `assets` / `ai-services` / `models` / `task-queue` 不在白名单内。需要修改 SETTING_ID_PATTERN 为更宽的 `^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$`（即支持任意 moduleId），或在 REGISTRY 内允许动态 moduleId 段。
> **修复建议**: 这是 2026-07-30 之后的 follow-up issue（本标准文档不展开 fix patch，由专门 PR 处理）。

### Step 3 ─ 写贡献文件

**新建文件**: `src/shared/module-registry.assets.ts`

```typescript
// src/shared/module-registry.assets.ts
// 01-03-asset-management: 资产扫描并发数配置贡献
import { useAppConfigStore, type ModuleConfigContribution } from '@shared/stores/appConfigStore';

const DEFAULT_SCAN_CONCURRENCY = 4;

export const ASSETS_SCAN_CONFIG_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'assets',
  items: [
    {
      id: 'assets.scanConcurrency',
      label: '扫描并发数',
      description: '同时扫描的资产数量（1-16，过高会触发 IO 瓶颈）',
      control: 'slider',
      defaultValue: DEFAULT_SCAN_CONCURRENCY,
      value: useAppConfigStore.getState().getSetting<number>('assets.scanConcurrency'),
      controlProps: { min: 1, max: 16, step: 1, integer: true },
      category: 'task-queue',       // §5 归属规则：归到「任务队列」而非「资产」
      keywords: ['scan', 'concurrency', 'asset', '扫描', '并发', '资产'],
    },
  ],
};
```

**参考实现**:
- `src/shared/module-registry.diagnosticHealth.ts`（19-source-health-monitor）— 3 字段 contribution 范例

### Step 4 ─ 接入 registerAllModules()

**文件**: `src/shared/module-registry.tsx`

```typescript
// ── 01-03-asset-management: 注册资产扫描并发数配置贡献 ──
import { ASSETS_SCAN_CONFIG_CONTRIBUTION } from '@shared/module-registry.assets';

export function registerAllModules(): void {
  const { registerModule } = useModuleRegistryStore.getState();
  MODULE_DEFS.forEach((mod) => registerModule(mod));

  // 既有: 19-source-health-monitor
  useAppConfigStore.getState().registerContribution(DIAGNOSTIC_HEALTH_CONTRIBUTION);

  // 新增: 01-03-asset-management
  useAppConfigStore.getState().registerContribution(ASSETS_SCAN_CONFIG_CONTRIBUTION);
}
```

### Step 5 ─ 业务模块读取

**响应式订阅**（UI 自动响应变化）:

```typescript
// 在 assets 模块任意组件中:
import { useAppConfigStore } from '@shared/stores/appConfigStore';

const scanConcurrency = useAppConfigStore((s) => s.getSetting<number>('assets.scanConcurrency'));

useEffect(() => {
  // 启动扫描器时使用新值
  scanner.setConcurrency(scanConcurrency);
}, [scanConcurrency]);
```

**一次性读取**（命令式）:

```typescript
// 在资产扫描器启动入口:
const initialConcurrency = useAppConfigStore.getState().getSetting<number>('assets.scanConcurrency');
scanner.start({ concurrency: initialConcurrency });
```

---

## 5. Category 归属规则

> **设置项归到哪个 category 看业务关联，而非模块归属**。

| Category | 涵盖场景 | 示例 |
|----------|---------|------|
| `general` | 基础界面与工作区通用 | 主题切换、自动更新、调试模式 |
| `appearance` | 视觉与布局 | 字体大小、侧边栏宽度、配色 |
| `storage` | 存储与缓存 | 缩略图缓存、临时文件清理 |
| `ai-services` | AI Provider 与调用 | API Key（占位）、请求超时、并发 |
| `task-queue` | 任务调度与并发 | **扫描并发**、队列长度、并发执行数 |
| `plugins` | 插件管理 | 插件自动启用、签名校验 |
| `models` | 模型管理 | 模型目录、下载源、自动校验 |
| `notifications` | 通知与提示 | 系统通知、声音、免打扰 |
| `keyboard` | 快捷键 | 键位冲突检测、键位重置 |
| `security` | 安全与权限 | 自动锁屏、敏感操作二次确认 |
| `diagnostics` | 诊断与监控 | 源健康度、日志级别、性能采样 |
| `about` | 关于与版本 | 版本号、升级渠道、协议 |

### 5.1 关键判定

- **扫描并发数** → `task-queue`（业务上是任务调度参数），**不归** `assets` 模块所属
- **资产缩略图大小** → `appearance`（视觉相关），**不归** `assets`
- **诊断源健康度** → `diagnostics`（运维维度），**不归** `diagnostic` 模块本身（已实现范例，category = `'extensions'` 因旧 enum 缺失，复用为兼容占位）
- **AI Provider API Key** → `security`（敏感），**不归** `ai-services` 详情面板

> 历史遗留：`diagnostic.*` 设置项当前 `category = 'extensions'`（旧 enum 别名），不影响功能但非最优。后续重构可改 `'diagnostics'`。

---

## 6. Agent 信号 — 何时该放进系统设置

> **关键**: 不是所有参数都要进系统设置。下面 3 个信号**同时满足**才放，**否则放模块内置面板更合适**。

### 信号 1: 这是「用户可调的运行时参数」(不是业务常量)

✅ 放系统设置: 扫描并发数（用户机器性能不同 → 需调）
❌ 不放: 资产表字段长度上限（开发期常量，跨用户一致）

### 信号 2: 这个值「需要持久化到用户机器」(不是 transient runtime state)

✅ 放系统设置: 主题模式（用户切换后下次启动仍生效）
❌ 不放: 当前选中的资产 ID（属于 transient state，由其他 store 管理）

### 信号 3: 这个值「影响多个用户场景」(不是单次操作单值)

✅ 放系统设置: 扫描并发数（影响扫描、重索引、校验等多个流程）
❌ 不放: 某次扫描任务的进度阈值（单任务参数，任务级配置）

### 决策矩阵

| 信号 1 | 信号 2 | 信号 3 | 放系统设置？ |
|:------:|:------:|:------:|:----------:|
| ✅ | ✅ | ✅ | **✅ 放** |
| ✅ | ✅ | ❌ | ⚠️ 放模块级 config，注入 store 但不进 Settings 页 |
| ✅ | ❌ | * | ❌ 模块运行时变量（zustand store 普通字段） |
| ❌ | * | * | ❌ 业务常量，写死在前端/后端 |

---

## 7. 反例 — 不该放入系统设置的 4 类

### 7.1 临时状态

```typescript
// ❌ 错误: 把"当前选中的资产 ID"放系统设置
const selectedAssetId = useAppConfigStore((s) => s.getSetting<string>('assets.selectedId'));
// 应该是: usePanelStore((s) => s.selectedAsset)
```

### 7.2 业务数据

```typescript
// ❌ 错误: 把"资产总数 / 任务数"放系统设置
const totalAssets = useAppConfigStore((s) => s.getSetting<number>('assets.totalCount'));
// 应该是: useQuery 拉 API /api/v1/assets/stats 或派生 selector
```

### 7.3 一次性操作

```typescript
// ❌ 错误: 把"是否显示 onboarding 引导"放系统设置
const showOnboarding = useAppConfigStore((s) => s.getSetting<boolean>('ui.showOnboarding'));
// 应该是: onboarding 完成时直接 DELETE FROM user_preferences
//   或前端 localStorage 单 key（不跨标签页、不跨设备）
```

### 7.4 派生计算值

```typescript
// ❌ 错误: 把"已用磁盘空间百分比"放系统设置
const diskUsage = useAppConfigStore((s) => s.getSetting<number>('storage.diskUsagePercent'));
// 应该是: useStorageStats() hook，组合 system_settings.storage_limit + 实时统计
```

---

## 8. 测试覆盖矩阵

> 任何新增 ModuleConfigContribution 必须覆盖下列 3 件套测试。

### 8.1 单元测试

**文件**: `src/__tests__/unit/<module>-contribution.test.ts`

```typescript
// 验证 ASSETS_SCAN_CONFIG_CONTRIBUTION 结构合规
import { ASSETS_SCAN_CONFIG_CONTRIBUTION } from '@shared/module-registry.assets';
import { SETTING_REGISTRY } from '@shared/stores/appConfigStore';

describe('ASSETS_SCAN_CONFIG_CONTRIBUTION', () => {
  it('every item.id must be in SETTING_REGISTRY', () => {
    ASSETS_SCAN_CONFIG_CONTRIBUTION.items.forEach((item) => {
      expect(SETTING_REGISTRY[item.id]).toBeDefined();
    });
  });

  it('every item.value matches defaultValue when no API data', () => {
    // 模拟 loadConfigFromApi 返回空
    // 期望 contribution 的 value = defaultValue
  });

  it('moduleId is unique (no duplicate register)', () => {
    const { registerContribution } = useAppConfigStore.getState();
    expect(() => registerContribution(ASSETS_SCAN_CONFIG_CONTRIBUTION)).toThrow(
      E_CONFIG_MODULE_DUPLICATE,
    ); // 第二次抛错
  });
});
```

### 8.2 契约测试

**文件**: `src/__tests__/contract/<module>-config-contract.test.ts`

参考: `src/__tests__/contract/useAppConfigStore.test.ts`

```typescript
// 验证 contribution 修改会触发 app-config:change 事件
it('setSetting inside contribution triggers cross-tab sync', () => {
  const { setSetting } = useAppConfigStore.getState();
  setSetting('assets.scanConcurrency', 8);

  // 期望: app-config:change CustomEvent 被派发
  // 期望: localStorage 'settings:broadcast' 被写入
});
```

### 8.3 E2E 测试

**文件**: `e2e/<module>-settings-flow.spec.ts`

参考: `e2e/e2e-system-settings-1-crud-loop.spec.ts`（已有 4 个 system-settings E2E）

```typescript
// Playwright: 打开 Settings → 切到分类 → 调设置项 → 验证持久化
test('user can adjust assets.scanConcurrency via Settings UI', async ({ page }) => {
  await page.goto('/models');
  await page.click('button[aria-label="系统设置"]');
  // 找到"扫描并发数"项
  // 拖动 slider → 验证 API PUT 请求 → 验证 store state 更新
});
```

---

## 9. 已知问题 / Follow-up

| Issue | 描述 | 影响 |
|-------|------|------|
| ISSUE-1 | `SETTING_ID_PATTERN` 仅允许 `ui` / `workbench` / `editor` / `diagnostic` 4 段前缀 | 新模块（assets / ai-services / models）的 contribution 中 `getSetting(...)` 会抛 E_CONFIG_SETTING_ID_INVALID |
| ISSUE-2 | `category: 'extensions'` 是 legacy alias，应改为 `'diagnostics'` | UIUX 一致性，非阻塞 |
| ISSUE-3 | `appConfigStore.loadConfigFromApi` 用 `Promise.allSettled(PERSISTED_KEYS.map(...))`，未持久化的 contribution 字段不会被加载 | 诊断贡献字段在 DB 无数据时使用默认值；若 DB 有值则读不到（要改用 listConfig 一次性拉） |

### 9.1 ISSUE-1 修复建议（不在本标准范围）

```typescript
// src/shared/stores/appConfigStore.ts
// 当前:
const SETTING_ID_PATTERN = /^(ui|workbench|editor|diagnostic)\.[a-z][a-zA-Z0-9]*$/;

// 改为（允许任意字母开头的 moduleId）:
const SETTING_ID_PATTERN = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;
```

> 同步调整 `validateSettingId` 的错误提示信息（"section.field" → "moduleId.fieldName"）。

### 9.2 ISSUE-3 修复建议（已有 list endpoint，store 尚未切换）

```typescript
// appConfigStore.ts::loadConfigFromApi
// 当前:
await Promise.allSettled(PERSISTED_KEYS.map(apiGetConfig));

// 改为:
const all = await listConfig();
const map = new Map(all.map(item => [item.key, item]));
PERSISTED_KEYS.forEach(key => {
  const item = map.get(key);
  if (item) container = setValueAtPath(container, key, deserializeValue(item.value));
});
```

> 优势: 1 次 HTTP 请求替代 N 次，且 `getSetting` 在后端 404 时不再发请求。

---

## 10. 附录 — 已实现的 ModuleConfigContribution 清单

| moduleId | 设置项 | 来源 | category | 文件 |
|----------|-------|------|---------|------|
| `diagnostic` | `diagnostic.sourceHealthThresholdMs` | 19-source-health-monitor | `extensions` (legacy alias) | `src/shared/module-registry.diagnosticHealth.ts` |
| `diagnostic` | `diagnostic.sourceHealthCheckIntervalMs` | 19-source-health-monitor | `extensions` | `src/shared/module-registry.diagnosticHealth.ts` |
| `diagnostic` | `diagnostic.sourceHealthDiagCooldownMs` | 19-source-health-monitor | `extensions` | `src/shared/module-registry.diagnosticHealth.ts` |

> **新模块接入后请在本表追加一行**（PR review 必查项）。

---

## 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-29 | 初版 — 5 步流程 + 协议矩阵 + 9 段必含 + agent 信号 + 反例 + 测试覆盖 | doc-writer |
