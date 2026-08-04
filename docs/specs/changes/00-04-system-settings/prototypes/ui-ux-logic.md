---
layer: fact
---

# 00-04-system-settings — UI/UX 交互逻辑 v1.0

> **视觉源**: [`aigc-desktop-ui.design/pages/settings.html`](../../../../../aigc-desktop-ui.design/pages/settings.html)（标题: 系统设置 — AIGC Media Hub）
> **Spec 源**: [spec.md](../spec.md)（4 Requirements / 9 Scenarios / 4 Invariants / 4 Acceptance / 4 E2E）
> **变更摘要**: 从 spec.md 反向拆解交互逻辑 — ActivityBar 入口 → CategoryNav 分组切换 → SettingsGroup 表单操作 → KV CRUD → useAppConfigStore 持久化 → 跨标签页同步，覆盖 9 场景 / 4 Invariants / 4 错误分支。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `settings.html` | 系统设置 — AIGC Media Hub | SystemSettingsPage 完整视觉规范 — TitleBar/ActivityBar/CategoryNav/SettingsGroup/StatusBar 五区域 |

---

## 组件树（含 Tailwind class）

```
<SystemSettingsPage>                        ← flex-1 flex min-h-0 bg-background
├── <CategoryNav>                           ← w-56 shrink-0 flex flex-col bg-sidebar border-r border-border
│   ├── <CategorySearch>                    ← px-3 pt-3 pb-2
│   │   └── <SearchInput />                 ← flex items-center gap-2 px-2.5 rounded-md h-8 bg-input border border-border
│   │       ├── <SearchIcon />              ← w-[13px] h-[13px] text-muted-foreground
│   │       └── <input />                   ← bg-transparent text-xs text-foreground placeholder:"搜索设置..."
│   └── <CategoryList>                      ← flex-1 overflow-y-auto py-1
│       └── <CategoryItem /> ×12            ← flex items-center gap-2 px-4 py-1.5 text-sm cursor-pointer relative
│           │  active:   bg-sidebar-accent text-foreground + absolute left-0 w-0.5 h-4 rounded-r bg-primary
│           │  inactive: text-sidebar-foreground hover:bg-[rgba(255,255,255,0.04)]
│           ├── <CategoryIcon />            ← w-[15px] h-[15px]（Lucide 图标，颜色继承父级）
│           └── <span>{category.label}</span>
│
└── <SettingsContent>                       ← flex-1 min-h-0 overflow-y-auto bg-background
    ├── <SettingsHeader>                    ← px-6 pt-5 pb-4
    │   ├── <h1 />                           ← text-lg font-semibold text-foreground（当前分类标题）
    │   └── <p />                           ← text-xs mt-1 text-muted-foreground（分类描述）
    │
    └── <section> ×N                         ← {activeCategory.sections.map(...)}
        └── <SettingsSection>               ← px-6 py-4 border-b border-border
            ├── <h2 />                       ← text-sm font-medium mb-3 text-foreground（section 标题）
            │
            └── <SettingsItem /> ×M          ← flex items-center justify-between py-2.5
                ├── <SettingsItemLabel>      ← flex flex-col min-w-0
                │   ├── <span />             ← text-sm text-foreground（label）
                │   └── <SettingsItemDescription />  ← text-[11px] mt-0.5 text-muted-foreground（可选）
                │
                └── <SettingsControl />      ← 按 controlType 分发
                    ├── {toggle}    → <Toggle    value onToggle />
                    │                 ON:  w-9 h-5 rounded-full bg-primary dot-right
                    │                 OFF: w-9 h-5 rounded-full bg-muted dot-left
                    ├── {dropdown}  → <Dropdown  value options onChange />
                    │                  flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs
                    │                  bg-input border border-border text-foreground + chevron-down
                    ├── {segmented} → <SegmentedControl value segments onChange />
                    │                  flex rounded-md overflow-hidden border border-border
                    │                  active: bg-primary text-primary-foreground
                    ├── {stepper}   → <StepperInput value min max step onChange />
                    │                  flex: [-] input [+] ，font-mono text-xs
                    ├── {text}      → <TextInput value onChange onBlur />
                    │                  h-7 rounded-md px-2 text-xs bg-input border border-border
                    │                  font-mono text-foreground
                    ├── {text+unit} → <TextInputWithUnit value unit onChange />
                    │                  input rounded-l-md + span rounded-r-md bg-muted
                    ├── {text+browse}→ <TextInputWithBrowse value onBrowse />
                    │                  input w-36 rounded-l-md + button rounded-r-md
                    └── {button}    → <ActionButton label onClick />
                                       px-3 h-7 rounded-md text-xs border border-border bg-transparent
```

---

## 交互流

### 交互流 1: ActivityBar 入口 → SystemSettingsPage 渲染

```
WHEN 用户点击 ActivityBar ⚙️ Settings 图标
  ├── layoutStore.activateModule("settings")
  ├── ModuleRegistry 查找 moduleId="settings" → lazy import SystemSettingsPage
  ├── SystemSettingsPage mount
  │   ├── useEffect: 从后端批量 GET 所有已注册的 config key
  │   │   → GET /api/v1/config/{key1}, /api/v1/config/{key2}, ...（并行）
  │   │   → 或 POST /api/v1/config/bulk GET（如果后端支持）
  │   ├── useAppConfigStore 初始化：忽略 localStorage，仅从 API 响应填充
  │   └── 渲染 CategoryNav（默认选中第一个有内容的分类）+ SettingsGroup
  └── THEN WorkbenchArea 展示 SystemSettingsPage，ActivityBar ⚙️ 图标 active（text-primary + 左侧竖条）
```

**关联 spec**: REQ-3 Scenario: ActivityBar 设置入口 + 页面渲染

---

### 交互流 2: 分类切换 → SettingsGroup 重渲染

```
WHEN 用户点击 CategoryNav 中 "AI 服务" 分类项
  ├── 本地 state: setActiveCategory("ai-services")
  ├── CategoryNav 重渲染
  │   ├── 旧分类 "通用" → inactive（text-sidebar-foreground）
  │   └── 新分类 "AI 服务" → active（bg-sidebar-accent text-foreground + 左侧 primary 竖条）
  ├── SettingsContent 重渲染
  │   ├── Header: "AI 服务设置" + "配置 AI 服务默认项与连接参数"
  │   └── SettingsGroup: 渲染 ai-services 分类的 section 列表
  │       └── SettingsItem: 默认 Provider / API 请求超时 / 并发任务数 / 自动故障转移 / API Key 管理
  └── THEN 右侧仅展示 "AI 服务" 相关设置项，其他分类设置项不可见
```

**关联 spec**: REQ-3 Scenario: contribution 分组渲染

---

### 交互流 3: Toggle 设置修改 → PUT 持久化 → UI 反馈

```
WHEN 用户点击 "自动故障转移" Toggle（OFF → ON）
  ├── 乐观更新: useAppConfigStore.set("agent.failover", true)（立即反映到 UI，Toggle dot 右移 + bg-primary）
  ├── API 请求: PUT /api/v1/config/agent.failover  body {"value": "true"}
  │   ├── 成功 (200)
  │   │   ├── react-query: invalidateQueries(["config", "agent.failover"])
  │   │   ├── StatusBar: "设置已自动保存"（绿色常驻文本）
  │   │   └── THEN Toggle 保持 ON，状态一致
  │   │
  │   ├── 失败 (400 — invalid_json)
  │   │   ├── Toggle 回弹: useAppConfigStore.set("agent.failover", false)（恢复旧值）
  │   │   ├── 错误提示: 由于 Toggle 由系统生成 JSON，400 不应发生；若发生 → StatusBar 红字 "保存失败: 值格式错误"
  │   │   └── THEN Toggle 回到 OFF，状态一致
  │   │
  │   └── 失败 (500 / 网络错误)
  │       ├── Toggle 回弹: 恢复旧值
  │       ├── StatusBar: 红字 "保存失败: 网络错误"，2s 后恢复常态
  │       └── THEN Toggle 回到 OFF，用户可重试
  │
  └── 跨标签页广播: 成功后通过 storage event 通知其他标签页 → 其他标签页 react-query refetch
```

**关联 spec**: REQ-1 Scenario: PUT 单条配置 + GET 回读一致 / PUT 非法 JSON value 返回 400 / REQ-4 Scenario: 跨标签页同步

---

### 交互流 4: 页面 reload → 配置恢复 → 不与 localStorage 混淆

```
WHEN 用户 F5 硬刷新页面（agent.default_model 已被改为 "claude-sonnet-4"）
  ├── useAppConfigStore 初始化
  │   ├── Step 1: 检查 localStorage 中是否有旧版 "app-config" key
  │   │   → 有残留 → 忽略（不读取，不打日志污染控制台）
  │   │
  │   ├── Step 2: 向后端批量请求已注册配置项
  │   │   → GET /api/v1/config/agent.default_model → 200 {"value": "\"claude-sonnet-4\""}
  │   │   → GET /api/v1/config/ui.theme → 200 {"value": "\"dark\""}
  │   │   → ...（所有已注册 key）
  │   │
  │   ├── Step 3: 未返回的 key → 使用 ModuleConfigContribution 中定义的默认值
  │   │   → GET /api/v1/config/no.such.key → 404 → useAppConfigStore 使用 default
  │   │
  │   └── Step 4: 所有值填充完毕 → SystemSettingsPage 重新渲染
  │       └── THEN "默认 Model" Dropdown 显示 "claude-sonnet-4"（非旧值）
```

**关联 spec**: REQ-4 Scenario: 设置变更后 reload 不丢 / localStorage 残留数据不污染

---

### 交互流 5: 跨标签页 storage event → 自动同步

```
WHEN 标签页 B 打开 Settings，标签页 A 修改 agent.default_model → "gpt-4o"
  ├── 标签页 A: PUT /api/v1/config/agent.default_model → 200
  │   └── localStorage.setItem("config-sync-signal", JSON.stringify({key, value, ts}))
  │       → 触发 window "storage" event（同源其他标签页收到）
  │
  ├── 标签页 B: 收到 storage event
  │   ├── Step 1: 解析 event.newValue
  │   │   ├── null → 忽略（清除事件）
  │   │   ├── 非 JSON → 忽略（非法数据）
  │   │   └── 合法 JSON {key, value, ts}
  │   │       ├── key 不匹配已注册 config key → 忽略（非本系统事件）
  │   │       └── key 匹配 → 继续
  │   │
  │   ├── Step 2: react-query.invalidateQueries(["config", key])
  │   │   → 触发 refetch: GET /api/v1/config/agent.default_model → "gpt-4o"
  │   │
  │   ├── Step 3: useAppConfigStore 更新
  │   │   → agent.default_model Dropdown 从旧值变为 "gpt-4o"
  │   │   → 短暂黄色边框闪烁 (300ms) + StatusBar "已在其他标签页更新"
  │   │
  │   └── THEN 标签页 B 在 500ms 内 UI 反映新值
```

**关联 spec**: REQ-4 Scenario: 跨标签页同步（4 边界处理：正常 / null / 非法 JSON / key 不匹配）

---

### 交互流 6: agent 重连 → 读取新默认值

```
WHEN 用户修改 agent.default_model 为 "claude-sonnet-4" 后 agent 执行 reconnect
  ├── agent (Python sidecar) 重连流程
  │   ├── Step 1: 读取 system_settings 表
  │   │   → SELECT value FROM system_settings WHERE key = 'agent.default_model'
  │   │   → "claude-sonnet-4"
  │   │
  │   ├── Step 2: 构建 system_prompt
  │   │   → 基础 system_prompt（内置指令集）
  │   │   → 读取 agent.system_prompt_suffix
  │   │       → 空字符串 → 不追加
  │   │       → 非空 → 追加到 system_prompt 末尾（如 "\n优先使用中文回答"）
  │   │
  │   ├── Step 3: 使用新 model 名初始化 LLM client
  │   │   → model = "claude-sonnet-4"（非重启前旧值）
  │   │
  │   └── THEN agent 下次 LLM 请求使用 claude-sonnet-4，无需重启 Python sidecar
```

**关联 spec**: REQ-2 Scenario: agent 重连后读取新默认值 / system_prompt_suffix 注入 / INV-SET-02

---

## 交互状态表

### 状态表 1: CategoryNav 状态

| 状态 | 条件 | CategoryList 渲染 | SearchInput |
|------|------|------------------|-------------|
| **default** | 页面初始加载，无搜索 | 12 个分类全部显示，"通用" active | 空，placeholder "搜索设置..." |
| **searching** | searchQuery 非空 | 仅显示匹配的分类（label 或 key 包含 query，忽略大小写） | 显示 query 文本，右侧可加 clear 按钮 |
| **no-results** | searchQuery 非空 && filtered.length === 0 | 居中 "search" 图标 + "未找到匹配的设置项"（text-xs text-muted-foreground） | 显示 query 文本 |
| **keyboard-nav** | 用户 ↑↓ 键导航 | 当前 focus 项高亮（bg-accent），Enter 选中 | 焦点在搜索框或列表 |

### 状态表 2: SettingsItem 控件状态

| 状态 | 触发条件 | Toggle | Dropdown | Stepper | TextInput | Button |
|------|---------|--------|----------|---------|-----------|--------|
| **loading** | API 数据未返回 | `animate-pulse bg-muted rounded-full w-9 h-5` | `animate-pulse bg-muted rounded-md h-7 w-24` | `animate-pulse bg-muted rounded-md h-7 w-20` | `animate-pulse bg-muted rounded-md h-7 w-32` | hidden（不显示 skeleton） |
| **loaded** | API 返回 200，值已填充 | ON/OFF 正常渲染 | 显示当前选项文本 + chevron | 当前数值 + +/- 按钮 | 当前文本值 | 正常渲染 |
| **saving** | PUT 请求进行中 | dot 轻微脉冲动画（opacity-70），不可点击 | chevron 替换为 `loader-2` 旋转图标，不可点击 | +/- 按钮 disabled | 边框变为 `border-primary` pulse，不可编辑 | 文字变为 "保存中..." + `loader-2` |
| **save-success** | PUT 返回 200 | 恢复常态 | 恢复常态 | 恢复常态 | 恢复常态 | 恢复常态 |
| **save-error** | PUT 返回 4xx/5xx | 回弹到旧值 + 短暂红框闪烁 | 回弹到旧值 + 短暂红框闪烁 | 回弹到旧值 + 短暂红框闪烁 | 红框 + 错误提示文本 | 红框 + "重试" 文本 |
| **syncing** | storage event 触发 | 黄色边框闪烁 300ms | 黄色边框闪烁 300ms | 黄色边框闪烁 300ms | 黄色边框闪烁 300ms | — |
| **disabled** | 后端不可达 (offline) | `opacity-50 pointer-events-none` | `opacity-50 pointer-events-none` | `opacity-50 pointer-events-none` | `opacity-50 pointer-events-none` | `opacity-50 pointer-events-none` |

### 状态表 3: 页面级状态

| 状态 | 条件 | CategoryNav | SettingsContent | StatusBar | 用户操作 |
|------|------|-------------|-----------------|-----------|---------|
| **initializing** | 页面 mount，API 请求中 | 分类列表正常渲染（静态数据），"通用" active | 所有控件 skeleton loading | green-dot "已连接" | — |
| **ready** | 所有 API 返回，数据填充完成 | 正常渲染，可交互 | 所有控件 loaded 态 | green-dot + "设置已自动保存" | 全部可交互 |
| **partial-ready** | 部分 API 返回 200，部分 404 | 正常渲染 | 200 的 key: loaded；404 的 key: 使用默认值（首次使用正常） | green-dot + "设置已自动保存" | 全部可交互 |
| **offline** | 后端不可达（fetch 失败） | 正常渲染（静态分类数据） | 顶部错误横幅 "无法连接到配置服务"，控件 disabled | red-dot "离线" | 只能切换分类查看结构 |
| **save-error** | 最近一次 PUT 失败 | 正常渲染 | 失败控件回弹 + 红框，其余正常 | 红字 "保存失败: {msg}"（2s 后恢复） | 失败控件可重试 |
| **conflict** | storage event 检测到冲突 | 正常渲染 | 冲突控件黄色闪烁 | "已在其他标签页更新"（2s 后恢复） | 新值已自动应用 |

### 状态表 4: 跨标签页 storage event 边界处理

| 边界 | event.newValue | 处理 | UI 反馈 |
|------|---------------|------|---------|
| **正常同步** | `{"key":"agent.default_model","value":"\"gpt-4o\"","ts":1721...}` | key 匹配 → react-query invalidate → refetch | 控件黄色闪烁 + StatusBar "已在其他标签页更新" |
| **null 值** | `null`（localStorage.removeItem 触发） | 忽略，不处理 | 无 |
| **非法 JSON** | `"{broken json"` | `try { JSON.parse } catch` → 忽略 | 无（静默吞掉，不污染控制台） |
| **key 不匹配** | `{"key":"other-app-setting",...}` | key 不在 ModuleConfigContribution 注册表中 → 忽略 | 无 |

---

## 数据流（Store → API → 组件）

### Store 架构

```
┌─────────────────────────────────────────────────────────────┐
│                   useAppConfigStore (Zustand)                │
│                                                             │
│  State:                                                     │
│    configMap: Record<string, string>   // key → JSON value  │
│    isLoading: boolean                                        │
│    errorMap: Record<string, string>    // key → error msg   │
│    lastSyncTs: number                                        │
│                                                             │
│  Actions:                                                   │
│    initConfig(): Promise<void>          // 批量 GET 初始化   │
│    getConfig(key): string | undefined   // 同步读取          │
│    setConfig(key, value): Promise<void> // PUT + invalidate  │
│    deleteConfig(key): Promise<void>     // DELETE（可选）    │
│    bulkSet(items): Promise<void>        // POST bulk         │
│    onStorageEvent(event): void          // 跨标签页处理      │
│                                                             │
│  Selectors (react-query wrapper):                           │
│    useConfig(key) → { data, isLoading, error, mutate }      │
│                                                             │
│  Persist: NONE（不再使用 localStorage，由后端替代）           │
│  Middleware: react-query integration（swr cache 策略）       │
└─────────────────────────────────────────────────────────────┘
```

### 数据流向图

```
ModuleConfigContribution（静态注册表）
  │
  ├──→ CategoryNav
  │     ├── 读取 registeredCategories[] → 渲染分类列表
  │     └── 本地 state: activeCategory, searchQuery
  │          → 过滤分类列表（searchQuery 匹配 label 或 key）
  │
  ├──→ SettingsContent
  │     ├── 读取 activeCategory → 获取 sections[]
  │     ├── 对每个 setting item:
  │     │   ├── key → useAppConfigStore.useConfig(key)
  │     │   │   → { data: value, isLoading, error }
  │     │   │   → 根据 controlType 渲染对应控件
  │     │   │   → onChange → useAppConfigStore.setConfig(key, newValue)
  │     │   │       → PUT /api/v1/config/{key}
  │     │   │       → react-query: invalidateQueries + refetch
  │     │   │
  │     │   └── 控件配置（controlType / options / min / max / unit）
  │     │       → 仅从 ModuleConfigContribution 读取（静态）
  │     │
  │     └── Dropdown options（动态数据）:
  │         ├── agent.default_model: GET /api/v1/ai-services/models → options[]
  │         └── agent.default_provider: GET /api/v1/ai-services/providers → options[]
  │
  ├──→ StatusBar
  │     ├── 读取 connectionStatus（healthStore）
  │     └── 读取 lastSyncTs + errorMap（useAppConfigStore）
  │          → green-dot "已连接" | red-dot "离线"
  │          → "设置已自动保存" | "保存失败: ..." | "正在保存..."
  │
  └──→ Agent (Python sidecar)
        ├── 读取 system_settings 表
        │   → agent.default_model / agent.default_provider / agent.system_prompt_suffix
        └── reconnect 时重新读取（不直接调 useAppConfigStore）
```

### API 契约映射

| Store Action | HTTP 方法 | 端点 | Request Body | Response |
|-------------|----------|------|-------------|---------|
| `initConfig()` | GET ×N | `/api/v1/config/{key}` | — | `{key, value}` 或 404 `{error:"not_found"}` |
| `setConfig(key, value)` | PUT | `/api/v1/config/{key}` | `{"value": "<JSON string>"}` | 200 `{key, value}` / 400 `{error, detail}` |
| `deleteConfig(key)` | DELETE | `/api/v1/config/{key}` | — | 200（幂等） |
| `bulkSet(items)` | POST | `/api/v1/config/bulk` | `{"items": [{key, value}]}` | 200 / 400（事务回滚） |

### react-query 集成策略

```typescript
// useConfig hook（每个 key 一个 query）
function useConfig(key: string) {
  return useQuery({
    queryKey: ['config', key],
    queryFn: () => fetch(`/api/v1/config/${key}`).then(r => r.json()),
    staleTime: 30_000,        // 30s 内优先缓存
    cacheTime: 5 * 60_000,    // 5min 垃圾回收
    retry: 1,                  // 失败重试 1 次
  });
}

// setConfig mutation
function useSetConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({key, value}) => fetch(`/api/v1/config/${key}`, {
      method: 'PUT',
      body: JSON.stringify({value}),
    }),
    onSuccess: (_, {key}) => {
      queryClient.invalidateQueries(['config', key]);
    },
  });
}
```

---

## 错误与边界处理

### 1. PUT 400 — 非法 JSON value → 回弹 + 错误提示

- **触发**: `PUT /api/v1/config/{key}` body `{"value": "{invalid json}"}` → 400 `{"error":"invalid_json","detail":"..."}`
- **处理**:
  1. 控件值回弹到修改前的旧值（从 useAppConfigStore 缓存恢复）
  2. TextInput: 边框变红 `border-[#EF4444]`，下方显示 `text-[11px] text-[#EF4444]` "值格式无效: {detail}"
  3. Toggle/Dropdown/Stepper: 由于值由系统控制（非用户手输），400 为异常 → 短暂红框闪烁 + StatusBar "保存失败: 内部错误"
  4. StatusBar 2s 后恢复常态
- **关联 Invariant**: INV-SET-01

### 2. GET 404 — 首次使用/未配置 → 使用默认值

- **触发**: `GET /api/v1/config/{key}` → 404 `{"error":"not_found"}`
- **处理**:
  1. react-query 捕获 404 → 返回 `undefined`（非 error）
  2. useAppConfigStore 检查 ModuleConfigContribution 中该 key 的 `defaultValue` → 使用默认值
  3. UI 渲染默认值（如 Toggle OFF、Dropdown 第一个选项）
  4. 用户首次修改时自动触发 PUT（即首次 upsert）
- **关联 spec**: REQ-1 Scenario: GET 不存在的 key 返回 404

### 3. 网络错误（后端不可达）→ 全页降级

- **触发**: `fetch()` rejected（NetworkError / timeout / 5xx 无响应）
- **处理**:
  1. 首次加载：所有控件保持 skeleton 状态，顶部渲染错误横幅
  2. 运行时操作：Toggle 回弹 + StatusBar 红字
  3. 错误横幅: `bg-[rgba(239,68,68,0.1)] border border-[#EF4444] rounded-md px-4 py-3`
     - 文本: "无法连接到配置服务"
     - 按钮: "重试"（重新调用 `initConfig()`）
  4. StatusBar: red-dot + "离线"
  5. 所有控件: `opacity-50 pointer-events-none`（disabled）
- **关联 Acceptance**: CRUD 端点需要后端可用

### 4. localStorage 残留 → 静默忽略

- **触发**: `useAppConfigStore` 初始化的 `persist` middleware 检测到 localStorage 中有旧版 `app-config` key
- **处理**:
  1. **不读取** localStorage 中的任何旧配置值
  2. **不删除** localStorage（避免影响其他模块的合法 localStorage 使用）
  3. 仅从 `/api/v1/config/*` 后端读取（若后端无数据则用 store 默认值）
- **关联 spec**: REQ-4 Scenario: localStorage 残留数据不污染

### 5. bulk 写入原子性 → 全部回滚错误

- **触发**: `POST /api/v1/config/bulk` 含 3 条 via Settings UI，后端检测到某条 value 非法
- **处理**:
  1. 后端返回 400（事务回滚，0 条写入）
  2. 前端: 显示错误横幅 "批量保存失败: {detail}"，所有受影响的控件保持原值
  3. 用户可逐条修改后重试或修正非法值后重新批量提交
- **关联 Invariant**: INV-SET-03
- **关联 spec**: REQ-1 Scenario: bulk 写入原子性（事务）

### 6. 跨标签页 — 4 边界处理

| 边界 | 条件 | 处理 |
|------|------|------|
| `newValue === null` | `localStorage.removeItem()` 触发 | 忽略，不做任何处理 |
| `newValue` 非合法 JSON | `JSON.parse` 抛出异常 | 静默忽略，不打日志（避免恶意/误触发的跨域 storage event 污染控制台） |
| `key` 不匹配 | parsed.key 不在 ModuleConfigContribution 注册表中 | 忽略（非本系统设置项） |
| 正常 | parsed.key 匹配且 JSON 合法 | react-query invalidate → refetch → UI 更新 |

- **关联 spec**: REQ-4 Scenario: 跨标签页同步（4 边界处理）

---

## 键盘快捷键

| 快捷键 | 作用域 | 动作 |
|--------|--------|------|
| `↑` / `↓` | CategoryNav focus | 在分类列表中上下导航 |
| `Enter` | CategoryNav focus | 选中当前高亮分类 |
| `Esc` | CategorySearch focus | 清空搜索框 |
| `Ctrl+S` / `⌘S` | SettingsContent | 无操作（自动保存，不触发浏览器保存对话框） |

---

## 模块接入清单

`SystemSettingsPage` 通过 `ModuleConfigContribution` 协议消费其他模块注册的设置项：

| 字段 | 要求 |
|------|------|
| `key` | `category.item` 格式（如 `agent.default_model`） |
| `label` | 中文 label ≤ 20 字 |
| `description` | 可选，中文描述 ≤ 60 字 |
| `controlType` | `"toggle"` \| `"dropdown"` \| `"segmented"` \| `"stepper"` \| `"text"` \| `"button"` |
| `defaultValue` | 首次使用时的 JSON 字符串默认值 |
| `category` | 归属分类 key（`"general"` / `"ai-services"` / `"storage"` / ...） |
| `section` | section 标题（如 "应用程序" / "AI 服务" / "任务队列"） |
| `order` | 10 的倍数（预留插入空间） |
| `options` | `controlType === "dropdown"` 时必须提供 `{label, value}[]`（或动态 endpoint） |
| `min` / `max` / `step` | `controlType === "stepper"` 时必须提供 |

> 协议不改动 `ModuleConfigContribution` 本身，仅消费其输出。
