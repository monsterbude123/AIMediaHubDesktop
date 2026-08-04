---
layer: fact
---

# 模块 2: AI 服务配置

> **版本**: v3.0.0-alpha.9  
> **依赖**: 无（平台基础模块）  
> **被依赖**: 任务队列、Workbench App Shell（00-02-app-shell — 未来将注册为 Workbench 模块）  
> **实施状态**: 🟢 **前端 UI 已完成** — 26-ui-redesign 已交付 ProviderCard + ProviderList + ProviderDetail 完整 UI 组件（接入等级 B），通过 `module-registry.tsx` 注册为 Workbench 模块。后端表结构已创建（01-scaffold-foundation），AI 服务网关将在 04-ai-services 阶段实施。  
> **00-02-app-shell 预留**: 已完成 — AIServicesPage 已注册为 Workbench 模块，通过 ModuleDef 协议接入。

## §0 摘要

- **功能**: OpenAI 兼容端点管理（chat/images/audio/embeddings）+ Key 轮询 + 故障转移
- **职责**: 平台只认 OpenAI 兼容协议；统一 AI 服务网关
- **状态**: 🟢 前端 UI 已完成（26-ui-redesign），后端待 04-ai-services 阶段实施
- **DoD**: OpenAICompatibleClient 完整 + Key 轮询 + NewAPI/OneAPI 兼容 + WebUI 配置

> **何时读**: 接入新 AI 服务 / 实现 Key 轮询 / 理解 OpenAI 兼容层
> **不读**: 写资产管理 / 任务队列 / 标签（这些模块消费本模块的端点）| [返回 INDEX](../INDEX.md)
---

## 1. 设计哲学

平台只认 **OpenAI 兼容协议**。所有 AI 服务端点必须有符合 OpenAI API 规范的 `/v1/chat/completions` 等标准端点。

```
平台只做一件事: 管理多个 OpenAI 兼容端点的连接配置

  ┌──────────────────────────────┐
  │ 平台                          │
  │ OpenAICompatibleClient        │
  │ POST /v1/chat/completions     │
  │ POST /v1/images/generations   │
  │ POST /v1/audio/speech         │
  │ POST /v1/audio/transcriptions │
  │ POST /v1/embeddings           │
  └──────┬───────────────────────┘
         │
    ┌────┴──────────────────────────────┐
    │  OpenAI 兼容端点 (任何服务商)        │
    ├────────────────────────────────────┤
    │ OpenAI │ DeepSeek │ Groq │ 通义千问  │
    │ 智谱 │ Mistral │ 本地 Ollama │ ... │
    └────────────────────────────────────┘
```

**核心原则**:

1. **协议即标准** — 平台内置 `OpenAICompatibleClient`，覆盖 Chat / Image / TTS / ASR / Embedding 全部能力
2. **配置即接入** — 新增任何 OpenAI 兼容端点只需一条数据库 INSERT，平台零代码变更
3. **端点即服务** — 每个端点是一个独立的 AI 服务配置，平台负责管理连接、Key 轮询、故障转移
4. **极简架构** — 不引入中间网关层，不区分 provider 类型。所有端点在平台上等权对待

---

## 2. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引）在 [schema.sql](../contracts/schema.sql)。本节只描述设计意图。

### 2.1 ai_service_configs — OpenAI 兼容端点

核心属性:

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | TEXT PK | 服务标识，如 "openai" |
| `name` | TEXT | 人类可读名称 |
| `endpoint` | TEXT | OpenAI 兼容端点 URL |
| `priority` | INTEGER | 优先级排序，数字越小越先尝试 |
| `models` | TEXT (JSON) | 从 `/v1/models` 动态发现的模型列表缓存 |
| `timeout_ms` | INTEGER | 请求超时，默认 30000 |
| `max_retries` | INTEGER | 最大重试次数，默认 3 |
| `proxy_*` | TEXT/INT | 可选的代理配置 (type/host/port) |

### 2.2 ai_service_keys — API Key

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | TEXT PK | Key 标识 |
| `service_id` | TEXT FK | → ai_service_configs(id) ON DELETE CASCADE |
| `key_encrypted` | TEXT | AES-256-GCM hex(iv:authTag:cipherText) |
| `key_prefix` | TEXT | Key 前缀用于 UI 展示（如 "sk-...a1b2"） |
| `rotation_index` | INTEGER | 轮询索引，原子递增 |
| `last_validated_at` | TEXT | 最后验证时间 |
| `last_error` | TEXT | 最后错误信息 |

### 2.3 设计说明

- **没有 `provider_type` 字段** — 所有服务都是 OpenAI 兼容协议，不需要区分类型
- **没有 `model_registry` 表** — 模型列表从 `/v1/models` 端点动态获取，不需要手动注册
- **没有 `capabilities` 字段** — 通过检查端点支持的模型和参数自动推断能力

---

## 3. 设计模式

| 模式 | 场景 |
|------|------|
| **策略模式** | 多 Key 轮询（Round-robin / Failover） |
| **工厂方法** | `AiServiceFactory::create(config)` → `OpenAICompatibleClient` |
| **观察者模式** | Key 验证结果事件通知 |

---

## 4. API 设计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/ai-services` | 服务列表 |
| POST | `/api/v1/ai-services` | 添加 OpenAI 兼容端点 |
| GET | `/api/v1/ai-services/:id` | 服务详情（含可用模型列表） |
| PUT | `/api/v1/ai-services/:id` | 更新端点配置 |
| DELETE | `/api/v1/ai-services/:id` | 删除端点 |
| POST | `/api/v1/ai-services/:id/validate` | 验证连接（调 `/v1/models`） |
| POST | `/api/v1/ai-services/:id/refresh-models` | 刷新模型列表 |
| GET | `/api/v1/ai-services/:id/keys` | Key 列表 |
| POST | `/api/v1/ai-services/:id/keys` | 添加 Key |
| DELETE | `/api/v1/ai-services/:id/keys/:kid` | 删除 Key |

### 4.1 添加服务的请求

```json
{
  "name": "DeepSeek",
  "endpoint": "https://api.deepseek.com/v1",
  "api_key": "sk-deepseek-xxx"
}
```

平台自动调用 `/v1/models` 发现可用模型列表。

---

## 5. 关键流程

### 5.1 添加服务

```
用户输入 name + endpoint + api_key
  → POST /api/v1/ai-services
  → 加密 Key → INSERT ai_service_configs + ai_service_keys
  → 后台调 GET {endpoint}/models → 获取模型列表
  → 更新 ai_service_configs.models JSON
  → 返回服务详情
```

### 5.2 任务调用

```
任务队列需要调用 AI:
  → 按 priority 排序所有 enabled=true 的服务
  → 获取第一个服务的活跃 Key（解密）
  → POST {endpoint}/chat/completions  (或 /images/generations)
  → 如果失败 → 重试 / 切换下一个 Key / 切换下一个服务
```

---

## 6. Key 轮询

```
1. 获取 service 下所有 enabled=true 的 keys
2. 按 rotation_index ASC 排序
3. Round-robin：每次使用后 rotation_index 移到最末（所有 Key 循环）
4. 当前 Key 失败 → 标记 last_error，尝试下一个
5. 所有 Key 耗尽 → 尝试下一个 priority 的服务
6. 所有服务耗尽 → AppError::Provider("All services exhausted")
```

**并发安全**: `rotation_index` 的递增使用 SQL `UPDATE ai_service_keys SET rotation_index = rotation_index + 1 WHERE id = ?`（原子操作），避免两个 Worker 同时读到相同的 rotation_index。也可用 `Arc<AtomicUsize>` 在内存中维护，启动时从 DB 初始化。

---

## 7. 多端点故障转移

当配置了多个 OpenAI 兼容端点时，平台按 `priority` 排序进行故障转移：

```
任务队列需要调用 AI:
  → 按 priority 排序所有 enabled=true 的端点
  → 获取当前端点的活跃 Key（解密）→ 执行请求
  → 如果失败 → 重试 / 切换下一个 Key / 切换到下一个端点
  → 所有端点耗尽 → AppError::Provider("All endpoints exhausted")
```

---

## 8. 错误处理

| 错误码 | 场景 |
|--------|------|
| 201001 | 端点连接失败 |
| 201002 | API Key 无效（401） |
| 201003 | 所有 Key 已耗尽 |
| 201007 | 网络超时（已重试 max_retries 次） |

---

## 9. Phase 范围

| 功能 | Phase 1 |
|------|:---:|
| 添加/管理 OpenAI 兼容端点 | ✅ |
| 自动发现模型列表 | ✅ |
| 多 Key 轮询 | ✅ |
| 连接验证 | ✅ |
| 多端点故障转移 | ✅ |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-05 | v3.0.0-alpha.6: 简化架构 — 移除 NewAPI 网关层引用；所有 AI 服务直接作为 OpenAI 兼容端点接入 |
| 2026-06-13 | v3.0.0-alpha.5: 砍掉 GeminiAdapter/OllamaAdapter/ComfyUIAdapter；统一为 OpenAICompatibleAdapter |
| 2026-06-13 | 初始版本 |
